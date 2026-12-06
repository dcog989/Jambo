<script lang="ts">
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import type { Board, Group, Settings, SortMode } from "../model/types";
import BookmarkImport from "./BookmarkImport.svelte";
import {
  addGroup,
  addLink,
  moveGroup,
  moveGroupTo,
  moveLink,
  removeGroup,
  removeLink,
  renameGroup,
  setGroupSort,
  setGroupSpan,
  setLinkIcon,
  updateLink,
} from "./boardOps";
import type { DragItem } from "./drag";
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
  onimport: (folders: ImportFolder[]) => string;
} = $props();

let dragging = $state<DragItem | null>(null);
let newGroup = $state("");
let addingGroup = $state(false);
let addGroupPanel = $state<HTMLDivElement>();
let boardElement: HTMLElement | undefined = $state();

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

function focusOnMount(node: HTMLInputElement) {
  node.focus();
}

const gridStyle = $derived(settings.columns === "auto" ? "" : `--columns: ${settings.columns}`);

function message(error: unknown): string {
  return error instanceof Error ? error.message : t("couldNotUpdateBoard");
}

function addGroupFromForm(event: SubmitEvent) {
  event.preventDefault();
  if (!newGroup.trim()) return;
  onchange(addGroup(board, newGroup));
  newGroup = "";
  addingGroup = false;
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

function dropOnLink(targetGroupId: string, targetLinkId: string) {
  if (!dragging) return;

  if (dragging.id === targetLinkId) return;
  const target = board.groups.find((group) => group.id === targetGroupId);
  const index = target?.links.findIndex((link) => link.id === targetLinkId) ?? 0;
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
): string | null {
  try {
    let next = updateLink(board, groupId, linkId, title, href);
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

function moveLinkBy(groupId: string, linkId: string, delta: number) {
  const group = board.groups.find((item) => item.id === groupId);
  const index = group?.links.findIndex((link) => link.id === linkId) ?? -1;
  if (index === -1) return;
  onchange(moveLink(board, linkId, groupId, index + delta));
}

function setSort(groupId: string, sort: SortMode) {
  onchange(setGroupSort(board, groupId, sort));
}

/** While a group is dragged, any drop outside a card lands in the gap under the pointer, or at the end. */
$effect(() => {
  if (dragging?.type !== "group") return;

  const onOver = (event: DragEvent) => event.preventDefault();
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    if (dragging?.type !== "group") return;

    const cards = boardElement ? [...boardElement.querySelectorAll(".group")] : [];
    const index = cards.findIndex((card) => {
      const rect = card.getBoundingClientRect();
      // The first card below the pointer, or in its row right of its half.
      if (event.clientY <= rect.top) return true;
      return event.clientY < rect.bottom && event.clientX < rect.left + rect.width / 2;
    });

    const target = board.groups[index];
    const last = board.groups.at(-1);
    if (target) dropOnGroup(target.id, false);
    else if (last) dropOnGroup(last.id, true);
  };

  window.addEventListener("dragover", onOver);
  window.addEventListener("drop", onDrop);
  return () => {
    window.removeEventListener("dragover", onOver);
    window.removeEventListener("drop", onDrop);
  };
});
</script>

<main
  bind:this={boardElement}
  class="board"
  class:icons={settings.showIcons}
  class:fixed={settings.columns !== "auto"}
  style={gridStyle}
>
  {#each board.groups as group (group.id)}
    <GroupCard
      {group}
      groups={board.groups}
      maxColumns={settings.columns === "auto" ? 0 : settings.columns}
      showIcons={settings.showIcons}
      iconSource={settings.iconSource}
      iconSize={settings.iconSize}
      {dragging}
      ondragstart={(item) => (dragging = item)}
      ondragend={() => (dragging = null)}
      ondropgroup={dropOnGroup}
      ondroplink={dropOnLink}
      onrename={(name) => onchange(renameGroup(board, group.id, name))}
      onsort={(sort) => setSort(group.id, sort)}
      onspan={(span) => onchange(setGroupSpan(board, group.id, span))}
      onremove={() => onchange(removeGroup(board, group.id))}
      onmovegroup={(delta) => moveGroupBy(group.id, delta)}
      onaddlink={(title, href) => addLinkTo(group.id, title, href)}
      onupdatelink={(linkId, title, href, targetGroupId) => updateLinkIn(group.id, linkId, title, href, targetGroupId)}
      onsetlinkicon={(linkId, svg) => onchange(setLinkIcon(board, group.id, linkId, svg))}
      onremovelink={(linkId) => onchange(removeLink(board, group.id, linkId))}
      onmovelink={(linkId, delta) => moveLinkBy(group.id, linkId, delta)}
      {onimport}
    />
  {/each}
  <div class="new-group" bind:this={addGroupPanel}>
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
              if (event.key === "Escape") addingGroup = false;
            }}
          >
          <button type="submit">{t("add")}</button>
          <button type="button" aria-label={t("cancelNewGroup")} onclick={() => (addingGroup = false)}>×</button>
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

.board.fixed {
  grid-template-columns: repeat(var(--columns), minmax(0, var(--board-track-max, 1fr)));
}

/* Icon cards size themselves to their icons, so a grid would leave their tracks empty. */
.board.icons {
  display: flex;
  flex-wrap: wrap;
}

@media (max-width: 720px) {
  .board,
  .board.fixed {
    width: 100%;
    grid-template-columns: 1fr;
  }
}

.new-group {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  opacity: var(--reveal-groups, 1);
  transition: opacity var(--fade-duration) ease;
}

.new-group:hover,
.new-group:focus-within {
  opacity: max(0.9, var(--reveal-groups, 1));
}

.new-group-panel {
  display: grid;
  gap: 0.75rem;
  box-sizing: border-box;
  width: 100%;
  max-width: 22rem;
  padding: 0.5rem;
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: var(--radius-large);
  background: var(--surface);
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

.import-title {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.add-group-toggle {
  width: 3rem;
  height: 3rem;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: var(--surface);
  color: inherit;
  font-size: 1.75rem;
  line-height: 1;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
}

.add-group-toggle:hover,
.add-group-toggle:focus-visible {
  border-color: rgba(255, 255, 255, 0.45);
  background: var(--surface-active);
}

@media (prefers-reduced-motion: reduce) {
  .new-group {
    transition: none;
  }
}
</style>
