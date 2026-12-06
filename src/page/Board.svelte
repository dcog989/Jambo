<script lang="ts">
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import type { Board, Category, Settings, SortMode } from "../model/types";
import BookmarkImport from "./BookmarkImport.svelte";
import {
  addCategory,
  addLink,
  moveCategory,
  moveCategoryTo,
  moveLink,
  removeCategory,
  removeLink,
  renameCategory,
  setCategorySort,
  setCategorySpan,
  setLinkIcon,
  updateLink,
} from "./boardOps";
import CategoryCard from "./CategoryCard.svelte";
import type { DragItem } from "./drag";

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
let newCategory = $state("");
let addingCategory = $state(false);
let addCategoryPanel = $state<HTMLDivElement>();
let boardElement: HTMLElement | undefined = $state();

$effect(() => {
  const panel = addCategoryPanel;
  if (!addingCategory) return;

  const closeOnPointerDown = (event: PointerEvent) => {
    if (event.target instanceof Node && panel?.contains(event.target)) return;
    addingCategory = false;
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

function addCategoryFromForm(event: SubmitEvent) {
  event.preventDefault();
  if (!newCategory.trim()) return;
  onchange(addCategory(board, newCategory));
  newCategory = "";
  addingCategory = false;
}

function dropOnCategory(categoryId: string, after: boolean) {
  if (!dragging) return;

  if (dragging.type === "category") {
    if (dragging.id !== categoryId) onchange(moveCategoryTo(board, dragging.id, categoryId, after));
  } else {
    const target = board.categories.find((category) => category.id === categoryId);
    if (target) onchange(moveLink(board, dragging.id, categoryId, target.links.length));
  }
  dragging = null;
}

function dropOnLink(targetCategoryId: string, targetLinkId: string) {
  if (!dragging) return;

  if (dragging.id === targetLinkId) return;
  const target = board.categories.find((category) => category.id === targetCategoryId);
  const index = target?.links.findIndex((link) => link.id === targetLinkId) ?? 0;
  onchange(moveLink(board, dragging.id, targetCategoryId, index));
  dragging = null;
}

function addLinkTo(categoryId: string, title: string, href: string): string | null {
  try {
    onchange(addLink(board, categoryId, title, href));
    return null;
  } catch (error) {
    return message(error);
  }
}

function updateLinkIn(
  categoryId: string,
  linkId: string,
  title: string,
  href: string,
  targetCategoryId: string,
): string | null {
  try {
    let next = updateLink(board, categoryId, linkId, title, href);
    if (targetCategoryId !== categoryId) {
      const target = next.categories.find((category) => category.id === targetCategoryId);
      if (!target) return t("categoryMissing");
      next = moveLink(next, linkId, targetCategoryId, target.links.length);
    }
    onchange(next);
    return null;
  } catch (error) {
    return message(error);
  }
}

function moveCategoryBy(categoryId: string, delta: number) {
  const index = board.categories.findIndex((category) => category.id === categoryId);
  if (index === -1) return;
  onchange(moveCategory(board, categoryId, index + delta));
}

function moveLinkBy(categoryId: string, linkId: string, delta: number) {
  const category = board.categories.find((item) => item.id === categoryId);
  const index = category?.links.findIndex((link) => link.id === linkId) ?? -1;
  if (index === -1) return;
  onchange(moveLink(board, linkId, categoryId, index + delta));
}

function setSort(categoryId: string, sort: SortMode) {
  onchange(setCategorySort(board, categoryId, sort));
}

/** While a category is dragged, any drop outside a card lands in the gap under the pointer, or at the end. */
$effect(() => {
  if (dragging?.type !== "category") return;

  const onOver = (event: DragEvent) => event.preventDefault();
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    if (dragging?.type !== "category") return;

    const cards = boardElement ? [...boardElement.querySelectorAll(".category")] : [];
    const index = cards.findIndex((card) => {
      const rect = card.getBoundingClientRect();
      // The first card below the pointer, or in its row right of its half.
      if (event.clientY <= rect.top) return true;
      return event.clientY < rect.bottom && event.clientX < rect.left + rect.width / 2;
    });

    const target = board.categories[index];
    const last = board.categories.at(-1);
    if (target) dropOnCategory(target.id, false);
    else if (last) dropOnCategory(last.id, true);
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
  {#each board.categories as category (category.id)}
    <CategoryCard
      {category}
      categories={board.categories}
      maxColumns={settings.columns === "auto" ? 0 : settings.columns}
      showIcons={settings.showIcons}
      iconSource={settings.iconSource}
      iconSize={settings.iconSize}
      {dragging}
      ondragstart={(item) => (dragging = item)}
      ondragend={() => (dragging = null)}
      ondropcategory={dropOnCategory}
      ondroplink={dropOnLink}
      onrename={(name) => onchange(renameCategory(board, category.id, name))}
      onsort={(sort) => setSort(category.id, sort)}
      onspan={(span) => onchange(setCategorySpan(board, category.id, span))}
      onremove={() => onchange(removeCategory(board, category.id))}
      onmovecategory={(delta) => moveCategoryBy(category.id, delta)}
      onaddlink={(title, href) => addLinkTo(category.id, title, href)}
      onupdatelink={(linkId, title, href, targetCategoryId) =>
        updateLinkIn(category.id, linkId, title, href, targetCategoryId)}
      onsetlinkicon={(linkId, svg) => onchange(setLinkIcon(board, category.id, linkId, svg))}
      onremovelink={(linkId) => onchange(removeLink(board, category.id, linkId))}
      onmovelink={(linkId, delta) => moveLinkBy(category.id, linkId, delta)}
      {onimport}
    />
  {/each}
  <div class="new-category" bind:this={addCategoryPanel}>
    {#if addingCategory}
      <div class="new-category-panel">
        <form class="new-category-form" onsubmit={addCategoryFromForm}>
          <input
            use:focusOnMount
            bind:value={newCategory}
            placeholder={t("newCategory")}
            aria-label={t("newCategory")}
            autocomplete="off"
            onkeydown={(event) => {
              if (event.key === "Escape") addingCategory = false;
            }}
          >
          <button type="submit">{t("add")}</button>
          <button type="button" aria-label={t("cancelNewCategory")} onclick={() => (addingCategory = false)}>×</button>
        </form>
        <div class="new-category-import">
          <p class="import-title">{t("importBookmarks")}</p>
          <BookmarkImport {onimport} />
        </div>
      </div>
    {/if}
    <button
      class="add-category-toggle"
      type="button"
      aria-label={t("newCategory")}
      title={t("newCategory")}
      aria-expanded={addingCategory}
      onclick={() => (addingCategory = !addingCategory)}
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

.new-category {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.5rem;
  opacity: var(--reveal-categories, 1);
  transition: opacity var(--fade-duration) ease;
}

.new-category:hover,
.new-category:focus-within {
  opacity: max(0.9, var(--reveal-categories, 1));
}

.new-category-panel {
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

.new-category-form {
  display: flex;
  gap: 0.5rem;
}

.new-category-form input {
  flex: 1;
  min-width: 0;
}

.new-category-import {
  display: grid;
  gap: 0.5rem;
}

.import-title {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.add-category-toggle {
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

.add-category-toggle:hover,
.add-category-toggle:focus-visible {
  border-color: rgba(255, 255, 255, 0.45);
  background: var(--surface-active);
}

@media (prefers-reduced-motion: reduce) {
  .new-category {
    transition: none;
  }
}
</style>
