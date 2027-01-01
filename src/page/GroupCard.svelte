<script lang="ts">
import { tick } from "svelte";
import { plural, t } from "../i18n";
import { visibleLinks } from "../model/sort";
import type { Group } from "../model/types";
import { usage } from "../model/usage.svelte.js";
import type { BoardActions, LinkView } from "./actions";
import BookmarkImport from "./BookmarkImport.svelte";
import { createDrag, type DragImage } from "./drag.svelte.js";
import { focusOnMount } from "./focus";
import LinkItem from "./LinkItem.svelte";

let {
  group,
  groups,
  view,
  actions,
  bookmarkAccess,
}: {
  group: Group;
  groups: Group[];
  view: LinkView;
  actions: BoardActions;
  bookmarkAccess: boolean;
} = $props();

const locked = $derived(group.bookmarkFolderId !== undefined);
let renaming = $state(false);
let draftName = $state("");
let addLinkDialog: HTMLDialogElement | undefined = $state();
let addTitleInput: HTMLInputElement | undefined = $state();
let newTitle = $state("");
let newHref = $state("");
let addError = $state<string | null>(null);
let nameButton: HTMLButtonElement | undefined = $state();

const links = $derived(visibleLinks(group, view.sort, usage));
/** Short groups shrink to the slots they have; longer groups wrap at the column cap. */
const iconColumns = $derived(
  Math.min(view.iconColumns, Math.max(1, links.length + (view.showIcons && !locked ? 1 : 0))),
);

function startRename() {
  if (locked) return;
  draftName = group.name;
  renaming = true;
}

function submitRename(event?: SubmitEvent) {
  event?.preventDefault();
  if (!renaming) return;
  if (draftName.trim()) actions.renameGroup(group.id, draftName);
  renaming = false;
  // Enter came from the keyboard and needs focus back; a blur from a click elsewhere already has it.
  if (event) void focusName();
}

function cancelRename() {
  renaming = false;
  void focusName();
}

async function focusName() {
  await tick();
  nameButton?.focus();
}

let section: HTMLElement | undefined = $state();
let ghost: HTMLElement | null = null;

const drag = createDrag({
  start: (item) => actions.dragStart(item),
  end: () => {
    ghost?.remove();
    ghost = null;
    actions.dragEnd();
  },
});

function startDrag(event: DragEvent) {
  if (locked) return;
  drag.start(event, { type: "group", id: group.id }, showGhost(event));
}

/**
 * A header-sized copy on a solid surface. It stays in the document until the drag
 * ends; Firefox paints the image after the tick, so removing it early loses it.
 */
function showGhost(event: DragEvent): DragImage | null {
  ghost?.remove();
  ghost = null;

  const header = section?.querySelector("header");
  if (!(header instanceof HTMLElement) || !event.dataTransfer) return null;

  const rect = header.getBoundingClientRect();
  const clone = header.cloneNode(true) as HTMLElement;
  clone.classList.add("ghost");
  clone.style.width = `${rect.width}px`;
  document.body.append(clone);
  ghost = clone;
  return { image: clone, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top };
}

function accept(event: DragEvent) {
  if (!locked) drag.accept(event);
}

function leave(event: DragEvent) {
  if (!locked) drag.leave(event, section);
}

function drop(event: DragEvent) {
  if (locked) return;
  event.stopPropagation();
  drag.drop(event, () => actions.dropGroup(event.clientX, event.clientY));
}

function startAddLink() {
  if (locked) return;
  addError = null;
  addLinkDialog?.showModal();
  addTitleInput?.select();
}

function onAddLinkClose() {
  addError = null;
}

function cancelAddLink() {
  addLinkDialog?.close();
}

/** The dialog is modal; a click on the backdrop outside its box closes it, as in the settings panel. */
function closeAddLinkOnBackdrop(event: PointerEvent) {
  const target = addLinkDialog;
  if (!target || event.target !== target) return;
  const rect = target.getBoundingClientRect();
  const outside =
    event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  if (outside) target.close();
}

function addLinkFromForm(event: SubmitEvent) {
  event.preventDefault();
  addError = actions.addLink(group.id, newTitle, newHref);
  if (!addError) {
    newTitle = "";
    newHref = "";
  }
}

function confirmRemove() {
  if (locked) return;
  const linksLabel = plural("linkCount", group.links.length);
  if (confirm(t("deleteGroupConfirm", [group.name, linksLabel]))) {
    actions.removeGroup(group.id);
  }
}
</script>

{#snippet addToggle()}
  <button
    class={["add-link-toggle", { icon: view.showIcons }]}
    type="button"
    style="anchor-name: --add-link-{group.id};"
    aria-label={t("addLinkTo", [group.name])}
    title={t("addLink")}
    onclick={startAddLink}
  >
    +
  </button>
{/snippet}

<section
  class={[
    "group",
    {
      icons: view.showIcons,
      dragging: drag.dragged,
      "drop-target":
        !locked &&
        drag.over &&
        actions.dragging !== null &&
        !(actions.dragging.type === "group" && actions.dragging.id === group.id),
    },
  ]}
  aria-label={group.name}
  style="--card-cols: {iconColumns};"
  bind:this={section}
  ondragenter={accept}
  ondragover={accept}
  ondragleave={leave}
  ondrop={drop}
>
  <header>
    {#if renaming}
      <form class="rename" onsubmit={submitRename}>
        <input
          {@attach focusOnMount({ select: true })}
          bind:value={draftName}
          aria-label={t("groupNameLabel")}
          onblur={() => submitRename()}
          onkeydown={(event) => {
            if (event.key === "Escape") cancelRename();
          }}
        >
      </form>
    {:else if locked}
      <span class="name locked" title={t("bookmarkSyncLocked")}>{group.name}</span>
    {:else}
      <button
        class="name"
        type="button"
        draggable="true"
        bind:this={nameButton}
        ondragstart={startDrag}
        ondragend={() => drag.end()}
        onclick={startRename}
        title={t("renameGroup")}
      >
        {group.name}
      </button>
    {/if}
    {#if view.showLinkCount}
      <span class="count" title={t("numberOfLinks")}>{group.links.length}</span>
    {/if}
    {#if !locked}
      <div class="menu">
        <button
          type="button"
          class="icon-button"
          popovertarget="group-menu-{group.id}"
          style="anchor-name: --group-menu-{group.id};"
          aria-label={t("actionsFor", [group.name])}
          title={t("actions")}
        >
          ☰
        </button>
        <div id="group-menu-{group.id}" popover class="menu-items" style="position-anchor: --group-menu-{group.id};">
          <button
            type="button"
            popovertarget="group-menu-{group.id}"
            popovertargetaction="hide"
            onclick={() => actions.moveGroup(group.id, -1)}
          >
            {t("moveBefore")}
          </button>
          <button
            type="button"
            popovertarget="group-menu-{group.id}"
            popovertargetaction="hide"
            onclick={() => actions.moveGroup(group.id, 1)}
          >
            {t("moveAfter")}
          </button>
          <button
            type="button"
            popovertarget="group-menu-{group.id}"
            popovertargetaction="hide"
            onclick={confirmRemove}
          >
            {t("deleteGroup")}
          </button>
        </div>
      </div>
    {/if}
  </header>

  <ul class={["links", { icons: view.showIcons }]}>
    {#each links as link (link.id)}
      <LinkItem {link} groupId={group.id} {groups} {view} {actions} />
    {/each}
    {#if view.showIcons && !locked}
      <li class="icon-slot">{@render addToggle()}</li>
    {/if}
  </ul>

  {#if !view.showIcons && !locked}
    {@render addToggle()}
  {/if}

  {#if !locked}
    <dialog
      class="form-dialog"
      bind:this={addLinkDialog}
      style="position-anchor: --add-link-{group.id};"
      aria-labelledby="add-link-title-{group.id}"
      onpointerdown={closeAddLinkOnBackdrop}
      onclose={onAddLinkClose}
    >
      <h2 id="add-link-title-{group.id}">{t("addLinkTo", [group.name])}</h2>
      <form class="add-link" onsubmit={addLinkFromForm}>
        <input
          bind:this={addTitleInput}
          bind:value={newTitle}
          placeholder={t("titleLabel")}
          aria-label={t("linkTitleLabel")}
          autocomplete="off"
        >
        <input
          bind:value={newHref}
          placeholder={t("linkAddressPlaceholder")}
          aria-label={t("linkAddressLabel")}
          required
          autocomplete="off"
        >
        <button type="submit" aria-label={t("addLinkTo", [group.name])}>{t("add")}</button>
        <button type="button" aria-label={t("cancelNewLink")} onclick={cancelAddLink}>×</button>
        {#if addError}
          <p class="error" role="alert">{addError}</p>
        {/if}
      </form>
      <div class="add-link-import">
        <p class="import-title">{t("importBookmarks")}</p>
        <BookmarkImport onimport={actions.importFolders} keepAccess={bookmarkAccess} />
      </div>
    </dialog>
  {/if}
</section>

<style>
.group {
  --group-opacity: var(--reveal-groups, 1);
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid transparent;
  border-radius: var(--radius-large);
}

/* Icon view sizes each card to the slots its links fill, capped by the column setting. */
.group.icons {
  --icon-gap: 0.375rem;
  --card-min: 8.5rem;
  box-sizing: border-box;
  flex: none;
  width: max(
    var(--card-min),
    calc(var(--card-cols) * var(--icon-size, 2rem) + (var(--card-cols) - 1) * var(--icon-gap) + 1.5rem + 2px)
  );
  max-width: 100%;
}

.group::before {
  content: "";
  position: absolute;
  inset: -1px;
  z-index: -1;
  border: 1px solid var(--border);
  border-radius: var(--radius-large);
  background: var(--surface);
  opacity: var(--group-opacity);
  transition: opacity var(--fade-duration) ease;
  pointer-events: none;
}

.group:hover,
.group:focus-within {
  --group-opacity: max(0.9, var(--reveal-groups, 1));
}

header {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  opacity: var(--group-opacity);
  transition: opacity var(--fade-duration) ease;
}

.name {
  flex: 1;
  min-height: 1.5rem;
  overflow: hidden;
  padding: 0;
  border: 0;
  border-radius: var(--radius-small);
  background: transparent;
  color: inherit;
  font-weight: 600;
  text-align: start;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name:hover,
.name:focus-visible {
  background: var(--overlay);
}

.name.locked,
.name.locked:hover {
  background: transparent;
  cursor: default;
}

.count {
  padding: 0 0.25rem;
  color: var(--text-muted);
  font-size: 0.75rem;
}

.menu > .icon-button {
  opacity: 0.65;
}

.menu > .icon-button:hover,
.menu > .icon-button:focus-visible,
.menu:has(.menu-items:popover-open) > .icon-button {
  opacity: 1;
}

.menu:has(.menu-items:popover-open) > .icon-button {
  background: var(--overlay-hover);
}

.group.dragging {
  opacity: 0.5;
}

:global(.ghost) {
  position: fixed;
  top: -10000px;
  left: -10000px;
  box-sizing: border-box;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-medium);
  background: var(--surface);
  box-shadow: var(--shadow-large);
  pointer-events: none;
}

.group.drop-target::before {
  border-color: var(--text-faint);
  background: var(--surface-active);
}

.rename input {
  width: 100%;
  box-sizing: border-box;
}

.links {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.links.icons {
  display: grid;
  grid-template-columns: repeat(auto-fit, var(--icon-size, 2rem));
  justify-content: center;
  gap: var(--icon-gap, 0.375rem);
  width: min(100%, calc(var(--card-cols) * var(--icon-size, 2rem) + (var(--card-cols) - 1) * var(--icon-gap)));
  margin-inline: auto;
}

.add-link {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  gap: 0.375rem;
}

.add-link input {
  min-width: 0;
}

.add-link input:first-child {
  grid-column: 1 / -1;
}

.add-link-import {
  display: grid;
  gap: 0.5rem;
}

.add-link-toggle {
  align-self: center;
  box-sizing: border-box;
  width: 2.75rem;
  height: 2.75rem;
  padding: 0;
  border: 1px dashed var(--control-border);
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: 1.5rem;
  line-height: 1;
  opacity: var(--group-opacity);
  transition: opacity var(--fade-duration) ease;
}

.add-link-toggle:hover,
.add-link-toggle:focus-visible {
  border-color: var(--control-border-hover);
  background: var(--overlay);
}

.icon-slot {
  display: flex;
  align-items: center;
  justify-content: center;
  align-self: center;
  height: 3rem;
}

.add-link-toggle.icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 3rem;
  height: 3rem;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: var(--surface);
  font-size: 1.75rem;
}

.add-link-toggle.icon:hover,
.add-link-toggle.icon:focus-visible {
  border-color: var(--control-border-hover);
  background: var(--surface-active);
}

.error {
  grid-column: 1 / -1;
}

@media (prefers-reduced-motion: reduce) {
  .group::before,
  header,
  .add-link-toggle.icon {
    transition: none;
  }
}
</style>
