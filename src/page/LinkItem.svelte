<script lang="ts">
import { tick } from "svelte";
import { t } from "../i18n";
import { isSvgMarkup } from "../model/iconImage";
import { type Group, ICON_SVG_MAX_BYTES, isSyncedGroup, type Link } from "../model/types";
import { safeHref } from "../model/url";
import { recordUse } from "../model/usage.svelte.js";
import type { BoardActions, LinkView } from "./actions";
import { createDrag } from "./drag.svelte.js";
import LinkIcon from "./LinkIcon.svelte";

let {
  link,
  groupId,
  groups,
  view,
  actions,
}: {
  link: Link;
  groupId: string;
  groups: Group[];
  view: LinkView;
  actions: BoardActions;
} = $props();

let editing = $state(false);
let draftTitle = $state("");
let draftHref = $state("");
let draftGroup = $state("");
let iconDraft = $state("");
let error = $state<string | null>(null);

let editDialog: HTMLDialogElement | undefined = $state();
let titleInput: HTMLInputElement | undefined = $state();

/** The edit dialog's up/down buttons only make sense in manual order; dragging switches to it. */
const movable = $derived(view.sort === "manual");
const locked = $derived(groups.find((group) => group.id === groupId)?.bookmarkFolderId !== undefined);
/** Synced groups are locked, so links can only be moved into manual groups. */
const moveTargets = $derived(groups.filter((group) => !isSyncedGroup(group)));
const iconLimitKb = String(ICON_SVG_MAX_BYTES / 1024);
/** Live check while pasting, so the message shows before Save. */
const iconError = $derived(iconProblem(iconDraft.trim()));

const href = $derived(safeHref(link.href));

function startEdit() {
  if (locked) return;
  draftTitle = link.title;
  draftHref = link.href;
  draftGroup = groupId;
  iconDraft = link.icon ?? "";
  error = null;
  editing = true;
  editDialog?.showModal();
  titleInput?.select();
}

function save(event: SubmitEvent) {
  event.preventDefault();
  if (iconError) return;

  const svg = iconDraft.trim();
  error = actions.updateLink(groupId, link.id, draftTitle, draftHref, draftGroup, svg || undefined);
  if (!error) editDialog?.close();
}

/** Mirrors the parser's icon rules so a bad paste gets a message instead of a silent fallback. */
function iconProblem(svg: string): string | null {
  if (!svg) return null;
  if (!isSvgMarkup(svg)) return t("customIconInvalid");
  if (new Blob([svg]).size > ICON_SVG_MAX_BYTES) return t("customIconTooLarge", [iconLimitKb]);
  return null;
}

function cancelEdit() {
  editDialog?.close();
}

/** Closing the dialog returns focus to the row's edit button, which may sit in another group after a move. */
async function finishEdit() {
  editing = false;
  await tick();
  document.querySelector<HTMLButtonElement>(`[data-link-edit="${link.id}"]`)?.focus();
}

function confirmRemove() {
  if (locked) return;
  if (!confirm(t("deleteLinkConfirm", [link.title]))) return;
  actions.removeLink(groupId, link.id);
}

let row: HTMLLIElement | undefined = $state();
/** True while the pointer is on the lower half, where the drop lands after the row. */
let dropAfter = $state(false);
const drag = createDrag({ start: (item) => actions.dragStart(item), end: () => actions.dragEnd() });

function startDrag(event: DragEvent) {
  if (locked) return;
  // Action buttons stay click-only, so a drag never starts from them.
  if (event.target instanceof Element && event.target.closest(".actions")) {
    event.preventDefault();
    return;
  }
  // Ghost of the whole row so the drag shows a link, not the anchor's URL chip.
  const rect = row && event.target !== row ? row.getBoundingClientRect() : undefined;
  drag.start(
    event,
    { type: "link", id: link.id, groupId },
    row && rect ? { image: row, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top } : null,
  );
}

/** Whether the pointer sits on the lower half, so the indicator and the drop agree. */
function isLowerHalf(event: DragEvent): boolean {
  const rect = row?.getBoundingClientRect();
  return rect ? event.clientY > rect.top + rect.height / 2 : false;
}

function accept(event: DragEvent) {
  if (locked) return;
  drag.accept(event);
  dropAfter = isLowerHalf(event);
}

function leave(event: DragEvent) {
  if (locked) return;
  drag.leave(event, row);
  if (!drag.over) dropAfter = false;
}

function drop(event: DragEvent) {
  if (locked) return;
  // A group drop is placed by the card's half, so let it bubble to the card.
  if (actions.dragging?.type === "group") {
    drag.clearOver();
    dropAfter = false;
    return;
  }
  event.stopPropagation();
  const after = isLowerHalf(event);
  dropAfter = false;
  drag.drop(event, () => actions.dropOnLink(groupId, link.id, after));
}

function markUsed(event: MouseEvent) {
  if (event.type === "auxclick" && event.button !== 1) return;
  recordUse(link.id);
}
</script>

{#snippet prefixIcon()}
  {#if view.showIconPrefix}
    <span class="prefix">
      <LinkIcon {link} source={view.iconSource} size={view.iconSize} />
    </span>
  {/if}
{/snippet}

<li
  class={[
    "link reveal",
    {
      icons: view.showIcons,
      dragging: drag.dragged,
      "drop-target":
        !locked &&
        drag.over &&
        actions.dragging !== null &&
        actions.dragging.type === "link" &&
        actions.dragging.id !== link.id,
      "drop-after": dropAfter && !locked,
    },
  ]}
  draggable={!editing && !locked}
  bind:this={row}
  ondragstart={startDrag}
  ondragend={() => drag.end()}
  ondragover={accept}
  ondragleave={leave}
  ondrop={drop}
>
  {#if view.showIcons}
    {#if href}
      <a
        class="icon-link"
        {href}
        rel="noreferrer"
        title={link.title}
        aria-label={link.title}
        onclick={markUsed}
        onauxclick={markUsed}
      >
        <LinkIcon {link} source={view.iconSource} size={view.iconSize} />
      </a>
    {:else}
      <span class="icon-link invalid" title={t("unsupportedAddress")} role="img" aria-label={link.title}>
        <LinkIcon {link} source={view.iconSource} size={view.iconSize} />
      </span>
    {/if}
  {:else}
    {#if href}
      <a {href} rel="noreferrer" title={href} onclick={markUsed} onauxclick={markUsed}>
        {@render prefixIcon()}
        <span class="label">{link.title}</span>
      </a>
    {:else}
      <span class="invalid" title={t("unsupportedAddress")}>
        {@render prefixIcon()}
        <span class="label">{link.title}</span>
      </span>
    {/if}
  {/if}
  {#if !locked}
    <span class="actions">
      <button
        type="button"
        class="icon-button"
        data-link-edit={link.id}
        aria-label={t("editLink", [link.title])}
        title={t("edit")}
        onclick={startEdit}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.5 13.5h3l7.5-7.5-3-3L2.5 10.5z" />
          <path d="M9 4l3 3" />
        </svg>
      </button>
    </span>

    <dialog class="edit-dialog" bind:this={editDialog} aria-labelledby="edit-dialog-{link.id}" onclose={finishEdit}>
      <form onsubmit={save}>
        <h2 id="edit-dialog-{link.id}">{t("edit")}</h2>
        <input bind:this={titleInput} bind:value={draftTitle} aria-label={t("linkTitleLabel")} autocomplete="off">
        <input bind:value={draftHref} aria-label={t("linkAddressLabel")} required autocomplete="off">
        <select bind:value={draftGroup} aria-label={t("groupLabel")}>
          {#each moveTargets as option}
            <option value={option.id}>{option.name}</option>
          {/each}
        </select>
        <label class="icon-field">
          {t("customIconLabel")}
          <textarea bind:value={iconDraft} rows="6" spellcheck="false" placeholder="<svg …>"></textarea>
        </label>
        {#if iconError}
          <p class="error" role="alert">{iconError}</p>
        {/if}
        {#if movable && draftGroup === groupId}
          <div class="order-actions">
            <button type="button" onclick={() => actions.moveLink(groupId, link.id, -1)}>{t("moveUp")}</button>
            <button type="button" onclick={() => actions.moveLink(groupId, link.id, 1)}>{t("moveDown")}</button>
          </div>
        {/if}
        <div class="edit-actions">
          <button type="button" class="destructive delete" onclick={confirmRemove}>{t("delete")}</button>
          <button type="submit">{t("save")}</button>
          <button type="button" onclick={cancelEdit}>{t("cancel")}</button>
        </div>
        {#if error}
          <p class="error" role="alert">{error}</p>
        {/if}
      </form>
    </dialog>
  {/if}
</li>

<style>
.link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.25rem;
  border-radius: var(--radius-small);
  --reveal: var(--group-opacity, var(--reveal-groups, 1));
}

.link:hover,
.link:focus-within {
  background: var(--overlay);
}

.link.dragging {
  opacity: 0.35;
}

.link.drop-target {
  box-shadow: inset 0 2px 0 var(--text-faint);
}

.link.drop-target.drop-after {
  box-shadow: inset 0 -2px 0 var(--text-faint);
}

.link.icons:hover,
.link.icons:focus-within {
  background: transparent;
}

.link:not(.icons) a,
.link:not(.icons) .invalid {
  display: flex;
  flex: 1;
  align-items: center;
  min-width: 0;
  gap: 0.4rem;
  overflow: hidden;
  text-decoration: none;
  transform-origin: left center;
  transition: transform var(--hover-duration) ease;
}

:global(html[dir="rtl"]) .link:not(.icons) a,
:global(html[dir="rtl"]) .link:not(.icons) .invalid {
  transform-origin: right center;
}

.link:not(.icons) .label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* A small tile before the title, scaled down from the icon view's own size token. */
.prefix {
  --icon-size: 1.25rem;
  flex: none;
  width: var(--icon-size);
  height: var(--icon-size);
}

.link:not(.icons) a {
  color: var(--accent-text, var(--accent));
}

.link:not(.icons):hover a,
.link:not(.icons):focus-within a {
  transform: scale(1.05);
}

.invalid {
  opacity: 0.6;
}

.link:not(.icons) a:hover,
.link:not(.icons) a:focus-visible {
  text-decoration: underline;
}

.actions {
  position: relative;
  z-index: var(--layer-content);
  display: flex;
  gap: 0.125rem;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--fade-duration) ease;
}

.link:focus-within .actions {
  opacity: 1;
  pointer-events: auto;
}

@media (hover: hover) {
  .link:hover .actions {
    opacity: 1;
    pointer-events: auto;
    transition-delay: 500ms;
  }
}

.actions .icon-button {
  opacity: 0.8;
}

.actions button svg {
  width: 0.875rem;
  height: 0.875rem;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.link.icons {
  position: relative;
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  padding: 0;
}

/* A revealed link has opacity below 1, which traps its actions in a stacking
   context below later rows; lift it while they are showing. */
.link.icons:hover,
.link.icons:focus-within {
  z-index: var(--layer-popover);
}

.icon-link {
  display: grid;
  flex: none;
  place-items: center;
  width: 100%;
  height: 100%;
  border-radius: calc(var(--icon-size, 2rem) * 0.25);
  background: var(--overlay);
  transition: transform var(--hover-duration) ease;
}

.link:hover .icon-link,
.link:focus-within .icon-link {
  transform: scale(1.15);
}

.icon-link:hover,
.icon-link:focus-visible {
  background: var(--overlay-active);
  text-decoration: none;
}

.icons .actions {
  position: absolute;
  top: 0;
  inset-inline-end: 0;
  z-index: var(--layer-popover);
}

/* A round overlay button, so the dots sit on the icon without covering it. */
.icons .actions button {
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: var(--surface-raised);
  font-size: 0.875rem;
  line-height: 1;
}

.icons .actions button:hover,
.icons .actions button:focus-visible {
  background: var(--surface-active);
}

/* A finger cannot hit a corner overlay without opening the link, so the edit button gets its own row. */
@media (hover: none) {
  .actions {
    opacity: 1;
    pointer-events: auto;
  }

  .link.icons {
    aspect-ratio: auto;
    flex-direction: column;
    gap: 0.125rem;
  }

  .icon-link {
    height: auto;
    aspect-ratio: 1;
  }

  .icons .actions {
    position: static;
  }

  .icons .actions button {
    display: grid;
    place-items: center;
    width: 100%;
    min-width: 0;
    height: 2rem;
    min-height: 2rem;
    border-color: transparent;
    border-radius: var(--radius-small);
    background: transparent;
  }
}

form {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.375rem;
  width: 100%;
}

form input:nth-child(2),
form select {
  grid-column: 1 / -1;
}

.edit-actions {
  display: flex;
  gap: 0.375rem;
}

.order-actions {
  display: flex;
  gap: 0.375rem;
}

.error {
  grid-column: 1 / -1;
}

.edit-dialog {
  width: min(26rem, 92vw);
}

.edit-dialog form {
  grid-template-columns: 1fr;
}

.edit-dialog .edit-actions {
  justify-content: end;
}

.edit-dialog .delete {
  margin-inline-end: auto;
}

.icon-field {
  display: grid;
  gap: 0.25rem;
}

.icon-field textarea {
  font-family: ui-monospace, monospace;
  font-size: 0.8rem;
}

@media (prefers-reduced-motion: reduce) {
  .link,
  a,
  .icon-link,
  .icons .actions {
    transition: none;
  }
}
</style>
