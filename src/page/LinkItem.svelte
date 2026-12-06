<script lang="ts">
import { t } from "../i18n";
import { type Category, ICON_SVG_MAX_BYTES, type IconSource, type Link } from "../model/types";
import { safeHref } from "../model/url";
import { recordUse } from "../model/usage.svelte.js";
import type { DragItem } from "./drag";
import LinkIcon from "./LinkIcon.svelte";

let {
  link,
  categoryId,
  categories,
  movable,
  showIcons,
  iconSource,
  iconSize,
  dragging,
  ondragstart,
  ondragend,
  ondrop,
  onupdate,
  onicon,
  onremove,
  onmove,
}: {
  link: Link;
  categoryId: string;
  categories: Category[];
  movable: boolean;
  showIcons: boolean;
  iconSource: IconSource;
  iconSize: number;
  dragging: DragItem | null;
  ondragstart: (item: DragItem) => void;
  ondragend: () => void;
  ondrop: (linkId: string) => void;
  onupdate: (linkId: string, title: string, href: string, categoryId: string) => string | null;
  onicon: (svg: string | undefined) => void;
  onremove: () => void;
  onmove: (delta: number) => void;
} = $props();

let editing = $state(false);
let draftTitle = $state("");
let draftHref = $state("");
let draftCategory = $state("");
let error = $state<string | null>(null);

let iconDialog: HTMLDialogElement | undefined = $state();
let iconDraft = $state("");
let iconError = $state<string | null>(null);
let iconOpen = $state(false);

const iconLimitKb = String(ICON_SVG_MAX_BYTES / 1024);

const href = $derived(safeHref(link.href));

function focusOnMount(node: HTMLInputElement) {
  node.focus();
  node.select();
}

function startEdit() {
  draftTitle = link.title;
  draftHref = link.href;
  draftCategory = categoryId;
  error = null;
  editing = true;
}

function save(event: SubmitEvent) {
  event.preventDefault();
  error = onupdate(link.id, draftTitle, draftHref, draftCategory);
  if (!error) editing = false;
}

function cancelOnEscape(event: KeyboardEvent) {
  if (event.key === "Escape") editing = false;
}

function confirmRemove() {
  if (confirm(t("deleteLinkConfirm", [link.title]))) onremove();
}

function openIcon() {
  iconDraft = link.icon ?? "";
  iconError = null;
  iconOpen = true;
  iconDialog?.showModal();
}

function closeIcon() {
  iconDialog?.close();
}

function saveIcon(event: SubmitEvent) {
  event.preventDefault();
  const svg = iconDraft.trim();
  if (!svg) {
    removeIcon();
    return;
  }
  if (!svg.toLowerCase().startsWith("<svg")) {
    iconError = t("customIconInvalid");
    return;
  }
  if (new Blob([svg]).size > ICON_SVG_MAX_BYTES) {
    iconError = t("customIconTooLarge", [iconLimitKb]);
    return;
  }
  onicon(svg);
  closeIcon();
}

function removeIcon() {
  onicon(undefined);
  closeIcon();
}

let row: HTMLLIElement | undefined = $state();
let dragged = $state(false);
let over = $state(false);

function startDrag(event: DragEvent) {
  // The grip and the row share one drag; menu buttons stay click-only.
  if (event.target instanceof Element && event.target.closest(".menu")) {
    event.preventDefault();
    return;
  }
  event.dataTransfer?.setData("text/plain", link.id);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  if (row && event.target !== row) {
    // Ghost of the whole row so the drag shows a link, not the anchor's URL chip.
    const rect = row.getBoundingClientRect();
    event.dataTransfer?.setDragImage(row, event.clientX - rect.left, event.clientY - rect.top);
  }
  dragged = true;
  ondragstart({ type: "link", id: link.id, categoryId });
}

function endDrag() {
  dragged = false;
  over = false;
  ondragend();
}

function dragOver(event: DragEvent) {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  over = true;
}

function dragLeave(event: DragEvent) {
  if (event.relatedTarget instanceof Node && row?.contains(event.relatedTarget)) return;
  over = false;
}

function drop(event: DragEvent) {
  event.preventDefault();
  over = false;
  // A category drop is placed by the card's half, so let it bubble to the card.
  if (dragging?.type === "category") return;
  event.stopPropagation();
  ondrop(link.id);
}

function markUsed(event: MouseEvent) {
  if (event.type === "auxclick" && event.button !== 1) return;
  recordUse(link.id);
}
</script>

<li
  class="link"
  class:icons={showIcons && !editing}
  class:editing
  class:dragging={dragged}
  class:drop-target={over && dragging !== null && !(dragging.type === "link" && dragging.id === link.id)}
  draggable={!editing && !iconOpen}
  bind:this={row}
  ondragstart={startDrag}
  ondragend={endDrag}
  ondragover={dragOver}
  ondragleave={dragLeave}
  ondrop={drop}
>
  {#if editing}
    <form onsubmit={save}>
      <input
        use:focusOnMount
        bind:value={draftTitle}
        aria-label={t("linkTitleLabel")}
        autocomplete="off"
        onkeydown={cancelOnEscape}
      >
      <input
        bind:value={draftHref}
        aria-label={t("linkAddressLabel")}
        required
        autocomplete="off"
        onkeydown={cancelOnEscape}
      >
      <select bind:value={draftCategory} aria-label={t("categoryLabel")}>
        {#each categories as option}
          <option value={option.id}>{option.name}</option>
        {/each}
      </select>
      <div class="edit-actions">
        <button type="submit">{t("save")}</button>
        <button type="button" onclick={() => (editing = false)}>{t("cancel")}</button>
      </div>
      {#if error}
        <p class="error" role="alert">{error}</p>
      {/if}
    </form>
  {:else}
    {#if showIcons}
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
          <LinkIcon {link} source={iconSource} size={iconSize} />
        </a>
      {:else}
        <span class="icon-link invalid" title={t("unsupportedAddress")} role="img" aria-label={link.title}>
          <LinkIcon {link} source={iconSource} size={iconSize} />
        </span>
      {/if}
    {:else}
      {#if href}
        <a {href} rel="noreferrer" title={href} onclick={markUsed} onauxclick={markUsed}>{link.title}</a>
      {:else}
        <span class="invalid" title={t("unsupportedAddress")}>{link.title}</span>
      {/if}
    {/if}
    <span class="actions">
      <div class="menu">
        <button
          type="button"
          popovertarget="link-menu-{link.id}"
          style="anchor-name: --link-menu-{link.id};"
          aria-label={t("actionsFor", [link.title])}
          title={t("actions")}
        >
          ☰
        </button>
        <div id="link-menu-{link.id}" popover class="menu-items" style="position-anchor: --link-menu-{link.id};">
          {#if movable}
            <button
              type="button"
              popovertarget="link-menu-{link.id}"
              popovertargetaction="hide"
              onclick={() => onmove(-1)}
            >
              {t("moveUp")}
            </button>
            <button
              type="button"
              popovertarget="link-menu-{link.id}"
              popovertargetaction="hide"
              onclick={() => onmove(1)}
            >
              {t("moveDown")}
            </button>
          {/if}
          <button type="button" popovertarget="link-menu-{link.id}" popovertargetaction="hide" onclick={startEdit}>
            {t("edit")}
          </button>
          <button type="button" popovertarget="link-menu-{link.id}" popovertargetaction="hide" onclick={openIcon}>
            {t("customIcon")}
          </button>
          <button type="button" popovertarget="link-menu-{link.id}" popovertargetaction="hide" onclick={confirmRemove}>
            {t("delete")}
          </button>
        </div>
      </div>
    </span>

    <dialog
      class="icon-dialog"
      bind:this={iconDialog}
      aria-labelledby="icon-dialog-{link.id}"
      onclose={() => (iconOpen = false)}
    >
      <form onsubmit={saveIcon}>
        <h2 id="icon-dialog-{link.id}">{t("customIcon")}</h2>
        <label>
          {t("customIconLabel")}
          <textarea bind:value={iconDraft} rows="8" spellcheck="false" placeholder="<svg …>"></textarea>
        </label>
        <p class="hint">{t("customIconHint", [iconLimitKb])}</p>
        {#if iconError}
          <p class="error" role="alert">{iconError}</p>
        {/if}
        <div class="dialog-actions">
          <button type="submit">{t("save")}</button>
          <button type="button" onclick={removeIcon} disabled={!link.icon}>{t("removeIcon")}</button>
          <button type="button" onclick={closeIcon}>{t("cancel")}</button>
        </div>
      </form>
    </dialog>
  {/if}
</li>

<style>
.link {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.125rem 0.25rem;
  border-radius: var(--radius-small);
  opacity: var(--reveal-links, 1);
  transition: opacity var(--fade-duration) ease;
}

.link:hover,
.link:focus-within {
  background: var(--overlay);
  opacity: max(0.9, var(--reveal-links, 1));
}

.link.dragging {
  opacity: 0.35;
}

.link.drop-target {
  box-shadow: inset 0 2px 0 var(--text-faint);
}

a,
.invalid {
  flex: 1;
  overflow: hidden;
  color: inherit;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;
  transform-origin: left center;
  transition: transform var(--hover-duration) ease;
}

.link:hover a,
.link:focus-within a {
  transform: scale(1.05);
}

.invalid {
  opacity: 0.6;
}

a:hover,
a:focus-visible {
  text-decoration: underline;
}

.actions {
  position: relative;
  z-index: var(--layer-content);
  display: flex;
  gap: 0.125rem;
  opacity: 0.5;
}

.link:hover .actions,
.link:focus-within .actions {
  opacity: 1;
}

.actions button {
  border: 0;
  background: transparent;
  color: inherit;
  padding: 0 0.125rem;
}

.menu-items {
  position: fixed;
  inset: auto;
  top: anchor(bottom);
  right: anchor(right);
  margin: 0.25rem 0 0;
  min-width: 7rem;
  padding: 0.25rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-medium);
  background: var(--surface-raised);
  box-shadow: var(--shadow-large);
  flex-direction: column;
  position-try-fallbacks: flip-block, flip-inline;
}

.menu-items:popover-open {
  display: flex;
}

.menu-items button {
  padding: 0.35rem 0.5rem;
  border: 0;
  border-radius: var(--radius-x-small);
  background: transparent;
  color: inherit;
  text-align: left;
}

.menu-items button:hover,
.menu-items button:focus-visible {
  background: var(--overlay-hover);
}

.link.icons {
  position: relative;
  width: var(--icon-size, 2rem);
  height: var(--icon-size, 2rem);
  padding: 0;
}

/* A revealed link has opacity below 1, which traps its actions in a stacking
   context below later rows; lift it while they are showing. */
.link.icons:hover,
.link.icons:focus-within,
.link.icons:has(.menu-items:popover-open) {
  z-index: var(--layer-popover);
}

.link.editing {
  width: 100%;
}

.link.icons:hover {
  background: transparent;
}

.icon-link {
  display: grid;
  flex: none;
  place-items: center;
  width: var(--icon-size, 2rem);
  height: var(--icon-size, 2rem);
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
  top: 100%;
  left: 0;
  z-index: var(--layer-popover);
  padding: 0.125rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-small);
  background: var(--surface-raised);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--fade-duration) ease;
}

.icons:focus-within .actions,
.icons:has(.menu-items:popover-open) .actions {
  opacity: 1;
  pointer-events: auto;
}

@media (hover: hover) {
  .icons:hover .actions {
    opacity: 1;
    pointer-events: auto;
    transition-delay: 800ms;
  }
}

.icons .menu-items {
  right: auto;
  left: anchor(left);
}

@media (hover: none) {
  .icons .actions {
    opacity: 1;
    pointer-events: auto;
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

.error {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--danger);
  font-size: 0.8rem;
}

.icon-dialog {
  width: min(38rem, 92vw);
  padding: 1rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-large);
  background: var(--surface);
  color: var(--text);
}

.icon-dialog::backdrop {
  background: rgba(0, 0, 0, 0.6);
}

.icon-dialog form {
  display: grid;
  grid-template-columns: 1fr;
  gap: 0.6rem;
}

.icon-dialog h2 {
  margin: 0;
  font-size: 1rem;
}

.icon-dialog label {
  display: grid;
  gap: 0.25rem;
  font-size: 0.85rem;
}

.icon-dialog textarea {
  font-family: ui-monospace, monospace;
  font-size: 0.8rem;
  resize: vertical;
}

.icon-dialog .hint {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.8rem;
}

.dialog-actions {
  display: flex;
  justify-content: end;
  gap: 0.5rem;
}

@media (prefers-reduced-motion: reduce) {
  .link,
  a,
  .icon-link {
    transition: none;
  }
}
</style>
