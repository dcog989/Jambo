<script lang="ts">
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import type { Board, Settings } from "../model/types";
import type { BoardActions, LinkView } from "./actions";
import BookmarkImport from "./BookmarkImport.svelte";
import {
  addGroup,
  addLink,
  linkDropIndex,
  moveGroup,
  moveGroupTo,
  moveLink,
  removeGroup,
  removeLink,
  renameGroup,
  setLinkIcon,
  updateLink,
} from "./boardOps";
import type { DragItem } from "./drag";
import { focusOnMount } from "./focus";
import GroupCard from "./GroupCard.svelte";

let {
  board,
  settings,
  onchange,
  onimport,
}: {
  board: Board;
  settings: Settings;
  onchange: (next: Board) => void;
  onimport: (folders: ImportFolder[]) => Promise<string>;
} = $props();

let dragging = $state<DragItem | null>(null);
let newGroup = $state("");
let addingGroup = $state(false);
let addGroupPanel = $state<HTMLDivElement>();
let addGroupToggle: HTMLButtonElement | undefined = $state();
let boardElement: HTMLElement | undefined = $state();

const view = $derived<LinkView>({
  showIcons: settings.showIcons,
  sort: settings.sort,
  iconSource: settings.iconSource,
  iconSize: settings.iconSize,
  maxIconColumns: settings.iconColumns,
});

const actions: BoardActions = {
  get dragging() {
    return dragging;
  },
  dragStart: (item) => (dragging = item),
  dragEnd: () => (dragging = null),
  dropGroup: dropGroupAt,
  dropOnLink,
  renameGroup: (groupId, name) => onchange(renameGroup(board, groupId, name)),
  removeGroup: (groupId) => onchange(removeGroup(board, groupId)),
  moveGroup: moveGroupBy,
  addLink: addLinkTo,
  updateLink: updateLinkIn,
  removeLink: (groupId, linkId) => onchange(removeLink(board, groupId, linkId)),
  importFolders: (folders) => onimport(folders),
};

$effect(() => {
  const panel = addGroupPanel;
  if (!addingGroup) return;

  const closeOnPointerDown = (event: PointerEvent) => {
    if (event.target instanceof Node && panel?.contains(event.target)) return;
    addingGroup = false;
  };
  document.addEventListener("pointerdown", closeOnPointerDown);
  return () => document.removeEventListener("pointerdown", closeOnPointerDown);
});

function message(error: unknown): string {
  return error instanceof Error ? error.message : t("couldNotUpdateBoard");
}

function addGroupFromForm(event: SubmitEvent) {
  event.preventDefault();
  if (!newGroup.trim()) return;
  onchange(addGroup(board, newGroup));
  newGroup = "";
  closeNewGroup();
}

/** Escape, Cancel and Add return to the toggle that opened the panel; a click outside already moved focus. */
function closeNewGroup() {
  addingGroup = false;
  addGroupToggle?.focus();
}

function dropOnGroup(groupId: string, after: boolean) {
  if (!dragging) return;

  if (dragging.type === "group") {
    if (dragging.id !== groupId) onchange(moveGroupTo(board, dragging.id, groupId, after));
  } else {
    const target = board.groups.find((group) => group.id === groupId);
    if (target) onchange(moveLink(board, dragging.id, groupId, target.links.length));
  }
  dragging = null;
}

function dropOnLink(targetGroupId: string, targetLinkId: string, after: boolean) {
  if (!dragging || dragging.id === targetLinkId) return;

  const index = linkDropIndex(board, dragging.id, targetGroupId, targetLinkId, after);
  if (index === null) return;
  onchange(moveLink(board, dragging.id, targetGroupId, index));
  dragging = null;
}

function addLinkTo(groupId: string, title: string, href: string): string | null {
  try {
    onchange(addLink(board, groupId, title, href));
    return null;
  } catch (error) {
    return message(error);
  }
}

function updateLinkIn(
  groupId: string,
  linkId: string,
  title: string,
  href: string,
  targetGroupId: string,
  icon: string | undefined,
): string | null {
  try {
    let next = setLinkIcon(updateLink(board, groupId, linkId, title, href), groupId, linkId, icon);
    if (targetGroupId !== groupId) {
      const target = next.groups.find((group) => group.id === targetGroupId);
      if (!target) return t("groupMissing");
      next = moveLink(next, linkId, targetGroupId, target.links.length);
    }
    onchange(next);
    return null;
  } catch (error) {
    return message(error);
  }
}

function moveGroupBy(groupId: string, delta: number) {
  const index = board.groups.findIndex((group) => group.id === groupId);
  if (index === -1) return;
  onchange(moveGroup(board, groupId, index + delta));
}

/** Places a group by the card geometry: before a card's left half, after its right half. */
function dropGroupAt(clientX: number, clientY: number) {
  const cards = boardElement ? [...boardElement.querySelectorAll(".group")] : [];
  const index = cards.findIndex((card) => {
    const rect = card.getBoundingClientRect();
    // The first card below the pointer, or in its row right of its half.
    if (clientY <= rect.top) return true;
    return clientY < rect.bottom && clientX < rect.left + rect.width / 2;
  });

  const target = board.groups[index];
  const last = board.groups.at(-1);
  if (target) dropOnGroup(target.id, false);
  else if (last) dropOnGroup(last.id, true);
}

/** Absorbs a drag released outside a card: a group lands by the pointer, a link is cancelled. */
function boardDragOver(event: DragEvent) {
  if (dragging) event.preventDefault();
}

function boardDrop(event: DragEvent) {
  if (!dragging) return;
  event.preventDefault();
  if (dragging.type === "group") dropGroupAt(event.clientX, event.clientY);
  dragging = null;
}
</script>

<main
  bind:this={boardElement}
  class="board"
  class:icons={settings.showIcons}
  ondragover={boardDragOver}
  ondrop={boardDrop}
>
  {#each board.groups as group (group.id)}
    <GroupCard {group} groups={board.groups} {view} {actions} />
  {/each}
  <div class="new-group reveal" bind:this={addGroupPanel}>
    {#if addingGroup}
      <div class="new-group-panel">
        <form class="new-group-form" onsubmit={addGroupFromForm}>
          <input
            use:focusOnMount
            bind:value={newGroup}
            placeholder={t("newGroup")}
            aria-label={t("newGroup")}
            autocomplete="off"
            onkeydown={(event) => {
              if (event.key === "Escape") closeNewGroup();
            }}
          >
          <button type="submit">{t("add")}</button>
          <button type="button" aria-label={t("cancelNewGroup")} onclick={closeNewGroup}>×</button>
        </form>
        <div class="new-group-import">
          <p class="import-title">{t("importBookmarks")}</p>
          <BookmarkImport {onimport} />
        </div>
      </div>
    {/if}
    <button
      class="add-group-toggle"
      type="button"
      bind:this={addGroupToggle}
      aria-label={t("newGroup")}
      title={t("newGroup")}
      aria-expanded={addingGroup}
      onclick={() => (addingGroup = !addingGroup)}
    >
      +
    </button>
  </div>
</main>

<style>
.board {
  display: grid;
  width: fit-content;
  max-width: 100%;
  grid-template-columns: repeat(auto-fit, minmax(260px, var(--board-track-max, 1fr)));
  align-items: start;
  gap: 1rem;
}

/* Icon cards size themselves to their icons, so a grid would leave their tracks empty. */
.board.icons {
  display: flex;
  flex-wrap: wrap;
}

@media (max-width: 720px) {
  .board {
    width: 100%;
    grid-template-columns: 1fr;
  }
}

.new-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  --reveal: var(--reveal-groups, 1);
}

.new-group-panel {
  display: grid;
  gap: 0.75rem;
  box-sizing: border-box;
  width: 100%;
  max-width: 22rem;
  padding: 0.5rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-large);
  background: var(--surface);
  /* Match the settings panel and menus, not the 16px page default. */
  font-size: var(--font-small);
}

.new-group-form {
  display: flex;
  gap: 0.5rem;
}

.new-group-form input {
  flex: 1;
  min-width: 0;
}

.new-group-import {
  display: grid;
  gap: 0.5rem;
}

.add-group-toggle {
  box-sizing: border-box;
  width: 3rem;
  height: 3rem;
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: var(--surface);
  color: inherit;
  font-size: 1.75rem;
  line-height: 1;
  box-shadow: var(--shadow-large);
}

.add-group-toggle:hover,
.add-group-toggle:focus-visible {
  border-color: var(--control-border-hover);
  background: var(--surface-active);
}

@media (prefers-reduced-motion: reduce) {
  .new-group {
    transition: none;
  }
}
</style>
