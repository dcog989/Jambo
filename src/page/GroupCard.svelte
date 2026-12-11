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
}: {
  group: Group;
  groups: Group[];
  view: LinkView;
  actions: BoardActions;
} = $props();

let renaming = $state(false);
let draftName = $state("");
let addingLink = $state(false);
let addLinkPanel = $state<HTMLDivElement>();
let newTitle = $state("");
let newHref = $state("");
let addError = $state<string | null>(null);
let nameButton: HTMLButtonElement | undefined = $state();

$effect(() => {
  const panel = addLinkPanel;
  if (!addingLink) return;

  const closeOnPointerDown = (event: PointerEvent) => {
    if (event.target instanceof Node && panel?.contains(event.target)) return;
    closeAddLink();
  };
  const closeOnEscape = (event: KeyboardEvent) => {
    if (event.key === "Escape") void cancelAddLink();
  };
  document.addEventListener("pointerdown", closeOnPointerDown);
  document.addEventListener("keydown", closeOnEscape);
  return () => {
    document.removeEventListener("pointerdown", closeOnPointerDown);
    document.removeEventListener("keydown", closeOnEscape);
  };
});

const links = $derived(visibleLinks(group, view.sort, usage));
const iconColumns = $derived(
  Math.min(
    view.maxIconColumns,
    Math.max(1, Math.ceil(Math.sqrt(links.length + (view.showIcons && !addingLink ? 1 : 0)))),
  ),
);

function startRename() {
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

function drop(event: DragEvent) {
  event.stopPropagation();
  drag.drop(event, () => actions.dropGroup(event.clientX, event.clientY));
}

function startAddLink() {
  addError = null;
  addingLink = true;
}

function closeAddLink() {
  addingLink = false;
  addError = null;
}

/** Escape and Cancel return to the toggle the form replaced; a click outside already moved focus. */
async function cancelAddLink() {
  closeAddLink();
  await tick();
  section?.querySelector<HTMLButtonElement>(".add-link-toggle")?.focus();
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
  const linksLabel = plural("linkCount", group.links.length);
  if (confirm(t("deleteGroupConfirm", [group.name, linksLabel]))) {
    actions.removeGroup(group.id);
  }
}
</script>

{#snippet addToggle()}
  <button
    class="add-link-toggle"
    class:icon={view.showIcons}
    type="button"
    aria-label={t("addLinkTo", [group.name])}
    title={t("addLink")}
    onclick={startAddLink}
  >
    +
  </button>
{/snippet}

<section
  class="group"
  class:icons={view.showIcons}
  class:dragging={drag.dragged}
  class:drop-target={drag.over &&
    actions.dragging !== null &&
    !(actions.dragging.type === "group" && actions.dragging.id === group.id)}
  aria-label={group.name}
  style="--card-cols: {iconColumns};"
  bind:this={section}
  ondragenter={drag.accept}
  ondragover={drag.accept}
  ondragleave={(event) => drag.leave(event, section)}
  ondrop={drop}
>
  <header>
    {#if renaming}
      <form class="rename" onsubmit={submitRename}>
        <input
          use:focusOnMount={{ select: true }}
          bind:value={draftName}
          aria-label={t("groupNameLabel")}
          onblur={() => submitRename()}
          onkeydown={(event) => {
            if (event.key === "Escape") cancelRename();
          }}
        >
      </form>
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
    <span class="count" title={t("numberOfLinks")}>{group.links.length}</span>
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
        <button type="button" popovertarget="group-menu-{group.id}" popovertargetaction="hide" onclick={confirmRemove}>
          {t("deleteGroup")}
        </button>
      </div>
    </div>
  </header>

  <ul class="links" class:icons={view.showIcons}>
    {#each links as link (link.id)}
      <LinkItem {link} groupId={group.id} {groups} {view} {actions} />
    {/each}
    {#if view.showIcons && !addingLink}
      <li class="icon-slot">{@render addToggle()}</li>
    {/if}
  </ul>

  {#if addingLink}
    <div class="add-link-panel" bind:this={addLinkPanel}>
      <form class="add-link" onsubmit={addLinkFromForm}>
        <input
          use:focusOnMount={{ select: true }}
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
        <BookmarkImport onimport={actions.importFolders} />
      </div>
    </div>
  {:else if !view.showIcons}
    {@render addToggle()}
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

/* Icon view has no titles to widen a card, so each card fits its icon block. */
.group.icons {
  --icon-gap: 0.375rem;
  --card-min: 8.5rem;
  --card-editing: 22rem;
  box-sizing: border-box;
  flex: none;
  width: max(
    var(--card-min),
    calc(var(--card-cols) * var(--icon-size, 2rem) + (var(--card-cols) - 1) * var(--icon-gap) + 1.5rem + 2px)
  );
  max-width: 100%;
}

/* The add form needs room, not the icon row. */
.group.icons:has(.add-link-panel) {
  width: min(var(--card-editing), 100%);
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
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.name:hover,
.name:focus-visible {
  background: var(--overlay);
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

.add-link-panel {
  display: grid;
  box-sizing: border-box;
  gap: 0.5rem;
  padding: 0.5rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-large);
  /* Raised above the group card's surface so the form reads as its own panel. */
  background: var(--surface-raised);
  font-size: var(--font-small);
  opacity: var(--group-opacity);
  transition: opacity var(--fade-duration) ease;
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
  aspect-ratio: 1;
}

.add-link-toggle.icon {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  border-radius: calc(var(--icon-size, 2rem) * 0.25);
  background: var(--overlay);
  font-size: calc(var(--icon-size, 2rem) * 0.625);
  transition:
    transform var(--hover-duration) ease,
    opacity var(--fade-duration) ease;
}

.add-link-toggle.icon:hover,
.add-link-toggle.icon:focus-visible {
  background: var(--overlay-active);
  transform: scale(1.15);
}

.error {
  grid-column: 1 / -1;
}

@media (hover: none) {
  /* The taller touch link cell (icon plus its edit row) must not stretch the square add tile. */
  .icon-slot {
    align-self: start;
  }
}

@media (prefers-reduced-motion: reduce) {
  .group::before,
  header,
  .add-link-panel,
  .add-link-toggle.icon {
    transition: none;
  }
}
</style>
