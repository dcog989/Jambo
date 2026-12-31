<script lang="ts">
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import { visibleLinks } from "../model/sort";
import { type Board, isSyncedGroup, type Settings } from "../model/types";
import { usage } from "../model/usage.svelte.js";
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
import GroupCard from "./GroupCard.svelte";

let {
  board,
  settings,
  bookmarkAccess,
  onchange,
  onimport,
  onmanualorder,
}: {
  board: Board;
  settings: Settings;
  /** Another active or saved profile needs the bookmark permission kept. */
  bookmarkAccess: boolean;
  onchange: (next: Board) => void;
  onimport: (folders: ImportFolder[]) => Promise<string>;
  onmanualorder: () => void;
} = $props();

let dragging = $state<DragItem | null>(null);
let newGroup = $state("");
let addGroupDialog: HTMLDialogElement | undefined = $state();
let addGroupInput: HTMLInputElement | undefined = $state();
let boardElement: HTMLElement | undefined = $state();

const view = $derived<LinkView>({
  showIcons: settings.showIcons,
  showLinkCount: settings.showLinkCount,
  showIconPrefix: settings.showIconPrefix,
  sort: settings.sort,
  iconSource: settings.iconSource,
  iconSize: settings.iconSize,
  iconColumns: settings.iconColumns,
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
  moveLink: moveLinkBy,
  addLink: addLinkTo,
  updateLink: updateLinkIn,
  removeLink: (groupId, linkId) => onchange(removeLink(board, groupId, linkId)),
  importFolders: (folders) => onimport(folders),
};

function message(error: unknown): string {
  return error instanceof Error ? error.message : t("couldNotUpdateBoard");
}

/** A manual drop leaves a sorted view, or the next render would restore the old order. */
function useManualOrder() {
  if (settings.sort !== "manual") onmanualorder();
}

/** Adopts the visible order, so a drop lands where it was released even when the stored order differs. */
function orderedBoard(): Board {
  if (settings.sort === "manual") return board;
  return {
    groups: board.groups.map((group) =>
      isSyncedGroup(group) ? group : { ...group, links: visibleLinks(group, settings.sort, usage) },
    ),
  };
}

function addGroupFromForm(event: SubmitEvent) {
  event.preventDefault();
  if (!newGroup.trim()) return;
  onchange(addGroup(board, newGroup));
  newGroup = "";
  closeNewGroup();
}

function startAddGroup() {
  addGroupDialog?.showModal();
  addGroupInput?.select();
}

function closeNewGroup() {
  addGroupDialog?.close();
}

/** The dialog is modal; a click on the backdrop outside its box closes it. */
function closeAddGroupOnBackdrop(event: PointerEvent) {
  const target = addGroupDialog;
  if (!target || event.target !== target) return;
  const rect = target.getBoundingClientRect();
  const outside =
    event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  if (outside) target.close();
}

function dropOnGroup(groupId: string, after: boolean) {
  if (!dragging) return;
  const target = board.groups.find((group) => group.id === groupId);
  if (!target || isSyncedGroup(target)) {
    dragging = null;
    return;
  }

  if (dragging.type === "group") {
    if (dragging.id !== groupId) onchange(moveGroupTo(board, dragging.id, groupId, after));
  } else {
    const next = orderedBoard();
    const targetNext = next.groups.find((group) => group.id === groupId);
    if (targetNext) {
      useManualOrder();
      onchange(moveLink(next, dragging.id, groupId, targetNext.links.length));
    }
  }
  dragging = null;
}

function dropOnLink(targetGroupId: string, targetLinkId: string, after: boolean) {
  if (!dragging || dragging.id === targetLinkId) return;
  if (board.groups.find((group) => group.id === targetGroupId)?.bookmarkFolderId !== undefined) return;

  const next = orderedBoard();
  const index = linkDropIndex(next, dragging.id, targetGroupId, targetLinkId, after);
  if (index === null) return;
  useManualOrder();
  onchange(moveLink(next, dragging.id, targetGroupId, index));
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
      if (isSyncedGroup(target)) return t("bookmarkSyncLocked");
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
  const source = board.groups[index];
  if (!source || isSyncedGroup(source)) return;
  onchange(moveGroup(board, groupId, index + delta));
}

/** Keyboard reorder for link rows; the boundaries are a no-op like the group menu. */
function moveLinkBy(groupId: string, linkId: string, delta: number) {
  const next = orderedBoard();
  const group = next.groups.find((item) => item.id === groupId);
  const index = group?.links.findIndex((link) => link.id === linkId) ?? -1;
  if (!group || index === -1) return;
  const target = index + delta;
  if (target < 0 || target >= group.links.length) return;
  useManualOrder();
  onchange(moveLink(next, linkId, groupId, target));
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

/** Absorbs the browser's default drop anywhere on the page, so a link released outside a card is cancelled instead of opened. */
$effect(() => {
  if (!dragging) return;

  const absorb = (event: DragEvent) => event.preventDefault();
  const finish = (event: DragEvent) => {
    event.preventDefault();
    if (dragging?.type === "group") dropGroupAt(event.clientX, event.clientY);
    dragging = null;
  };

  window.addEventListener("dragover", absorb);
  window.addEventListener("drop", finish);
  return () => {
    window.removeEventListener("dragover", absorb);
    window.removeEventListener("drop", finish);
  };
});
</script>

<main bind:this={boardElement} class={["board", { icons: settings.showIcons }]}>
  {#each board.groups as group (group.id)}
    <GroupCard {group} groups={board.groups} {view} {actions} {bookmarkAccess} />
  {/each}
  {#if !settings.bookmarkFolder}
    <div class="new-group reveal">
      <button
        class="add-group-toggle"
        type="button"
        style="anchor-name: --add-group;"
        aria-label={t("newGroup")}
        title={t("newGroup")}
        onclick={startAddGroup}
      >
        +
      </button>
    </div>
  {/if}

  <dialog
    class="form-dialog"
    bind:this={addGroupDialog}
    style="position-anchor: --add-group;"
    aria-labelledby="add-group-title"
    onpointerdown={closeAddGroupOnBackdrop}
  >
    <h2 id="add-group-title">{t("newGroup")}</h2>
    <form class="new-group-form" onsubmit={addGroupFromForm}>
      <input
        bind:this={addGroupInput}
        bind:value={newGroup}
        placeholder={t("newGroup")}
        aria-label={t("newGroup")}
        autocomplete="off"
      >
      <button type="submit">{t("add")}</button>
      <button type="button" aria-label={t("cancelNewGroup")} onclick={closeNewGroup}>×</button>
    </form>
    <div class="new-group-import">
      <p class="import-title">{t("importBookmarks")}</p>
      <BookmarkImport {onimport} keepAccess={bookmarkAccess} />
    </div>
  </dialog>
</main>

<style>
.board {
  display: grid;
  width: fit-content;
  max-width: 100%;
  grid-template-columns: repeat(auto-fit, minmax(260px, var(--board-track-max, 1fr)));
  align-items: start;
  gap: 2rem;
}

/* Icon cards size themselves to their icon slots and keep their content height. */
.board.icons {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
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
