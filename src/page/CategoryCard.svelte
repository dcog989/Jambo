<script lang="ts">
import { plural, t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import { visibleLinks } from "../model/sort";
import type { Category, IconSource, SortMode } from "../model/types";
import { usage } from "../model/usage.svelte.js";
import BookmarkImport from "./BookmarkImport.svelte";
import type { DragItem } from "./drag";
import LinkItem from "./LinkItem.svelte";

let {
  category,
  categories,
  maxColumns,
  showIcons,
  iconSource,
  iconSize,
  dragging,
  ondragstart,
  ondragend,
  ondropcategory,
  ondroplink,
  onrename,
  onsort,
  onspan,
  onremove,
  onmovecategory,
  onaddlink,
  onupdatelink,
  onsetlinkicon,
  onremovelink,
  onmovelink,
  onimport,
}: {
  category: Category;
  categories: Category[];
  maxColumns: number;
  showIcons: boolean;
  iconSource: IconSource;
  iconSize: number;
  dragging: DragItem | null;
  ondragstart: (item: DragItem) => void;
  ondragend: () => void;
  ondropcategory: (categoryId: string, after: boolean) => void;
  ondroplink: (categoryId: string, linkId: string) => void;
  onrename: (name: string) => void;
  onsort: (sort: SortMode) => void;
  onspan: (span: number) => void;
  onremove: () => void;
  onmovecategory: (delta: number) => void;
  onaddlink: (title: string, href: string) => string | null;
  onupdatelink: (linkId: string, title: string, href: string, categoryId: string) => string | null;
  onsetlinkicon: (linkId: string, svg: string | undefined) => void;
  onremovelink: (linkId: string) => void;
  onmovelink: (linkId: string, delta: number) => void;
  onimport: (folders: ImportFolder[]) => string;
} = $props();

let renaming = $state(false);
let draftName = $state("");
let addingLink = $state(false);
let addLinkPanel = $state<HTMLDivElement>();
let newTitle = $state("");
let newHref = $state("");
let addError = $state<string | null>(null);

$effect(() => {
  const panel = addLinkPanel;
  if (!addingLink) return;

  const closeOnPointerDown = (event: PointerEvent) => {
    if (event.target instanceof Node && panel?.contains(event.target)) return;
    cancelAddLink();
  };
  document.addEventListener("pointerdown", closeOnPointerDown);
  return () => document.removeEventListener("pointerdown", closeOnPointerDown);
});

const links = $derived(visibleLinks(category, usage));
const movable = $derived(category.sort === "manual");
const span = $derived(maxColumns > 0 ? Math.min(category.span, maxColumns) : 1);
/** Squarest icon block; the last row may be shorter. */
const iconColumns = $derived(
  Math.max(1, Math.ceil(Math.sqrt(links.length + (showIcons && !addingLink ? 1 : 0)))),
);
const cardColumns = $derived(Math.max(iconColumns, span));
const widths = $derived(Array.from({ length: maxColumns }, (_, index) => index + 1));
const sortOptions = [
  { mode: "manual", label: "manualSort" },
  { mode: "alpha", label: "alphaSort" },
  { mode: "most", label: "mostUsedSort" },
  { mode: "recent", label: "recentlyUsedSort" },
] as const;

function focusOnMount(node: HTMLInputElement) {
  node.focus();
  node.select();
}

function startRename() {
  draftName = category.name;
  renaming = true;
}

function submitRename(event?: SubmitEvent) {
  event?.preventDefault();
  if (!renaming) return;
  if (draftName.trim()) onrename(draftName);
  renaming = false;
}

function cancelRename() {
  renaming = false;
}

let section: HTMLElement | undefined = $state();
let dragged = $state(false);
let over = $state(false);
let ghost: HTMLElement | null = null;

function startDrag(event: DragEvent) {
  event.dataTransfer?.setData("text/plain", category.id);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
  showGhost(event);
  dragged = true;
  ondragstart({ type: "category", id: category.id });
}

/**
 * A header-sized copy on a solid surface. It stays in the document until the drag
 * ends; Firefox paints the image after the tick, so removing it early loses it.
 */
function showGhost(event: DragEvent) {
  ghost?.remove();
  ghost = null;

  const header = section?.querySelector("header");
  if (!(header instanceof HTMLElement) || !event.dataTransfer) return;

  const rect = header.getBoundingClientRect();
  const clone = header.cloneNode(true) as HTMLElement;
  clone.classList.add("ghost");
  clone.style.width = `${rect.width}px`;
  document.body.append(clone);
  ghost = clone;
  event.dataTransfer.setDragImage(clone, event.clientX - rect.left, event.clientY - rect.top);
}

function endDrag() {
  dragged = false;
  over = false;
  ghost?.remove();
  ghost = null;
  ondragend();
}

function dragOver(event: DragEvent) {
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
  over = true;
}

function dragLeave(event: DragEvent) {
  if (event.relatedTarget instanceof Node && section?.contains(event.relatedTarget)) return;
  over = false;
}

function drop(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
  over = false;
  const rect = section?.getBoundingClientRect();
  ondropcategory(category.id, rect ? event.clientX > rect.left + rect.width / 2 : false);
}

function startAddLink() {
  addError = null;
  addingLink = true;
}

function cancelAddLink() {
  addingLink = false;
  addError = null;
}

function cancelAddOnEscape(event: KeyboardEvent) {
  if (event.key === "Escape") cancelAddLink();
}

function addLinkFromForm(event: SubmitEvent) {
  event.preventDefault();
  addError = onaddlink(newTitle, newHref);
  if (!addError) {
    newTitle = "";
    newHref = "";
  }
}

function confirmRemove() {
  const linksLabel = plural("linkCount", category.links.length);
  if (confirm(t("deleteCategoryConfirm", [category.name, linksLabel]))) {
    onremove();
  }
}

function moveCategory(delta: number) {
  onmovecategory(delta);
}

function remove() {
  confirmRemove();
}
</script>

{#snippet addToggle()}
  <button
    class="add-link-toggle"
    class:icon={showIcons}
    type="button"
    aria-label={t("addLinkTo", [category.name])}
    title={t("addLink")}
    onclick={startAddLink}
  >
    +
  </button>
{/snippet}

<section
  class="category"
  class:icons={showIcons}
  class:dragging={dragged}
  class:drop-target={over && dragging !== null && !(dragging.type === "category" && dragging.id === category.id)}
  aria-label={category.name}
  style="--span: {span}; --card-cols: {cardColumns};"
  bind:this={section}
  ondragenter={dragOver}
  ondragover={dragOver}
  ondragleave={dragLeave}
  ondrop={drop}
>
  <header>
    {#if renaming}
      <form class="rename" onsubmit={submitRename}>
        <input
          use:focusOnMount
          bind:value={draftName}
          aria-label={t("categoryNameLabel")}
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
        ondragstart={startDrag}
        ondragend={endDrag}
        onclick={startRename}
        title={t("renameCategory")}
      >
        {category.name}
      </button>
    {/if}
    <span class="count" title={t("numberOfLinks")}>{category.links.length}</span>
    <div class="menu">
      <button
        type="button"
        popovertarget="category-menu-{category.id}"
        style="anchor-name: --category-menu-{category.id};"
        aria-label={t("actionsFor", [category.name])}
        title={t("actions")}
      >
        ☰
      </button>
      <div
        id="category-menu-{category.id}"
        popover
        class="menu-items"
        style="position-anchor: --category-menu-{category.id};"
      >
        {#if maxColumns > 0}
          <label class="menu-field">
            <span>{t("widthInColumns")}</span>
            <select
              class="width"
              onchange={(event) => onspan(Number((event.currentTarget as HTMLSelectElement).value))}
            >
              {#each widths as width}
                <option value={width} selected={span === width}>{width}</option>
              {/each}
            </select>
          </label>
        {/if}
        <p class="menu-heading">{t("sortLinks")}</p>
        {#each sortOptions as option}
          <label class="menu-radio">
            <input
              type="radio"
              name="sort-{category.id}"
              value={option.mode}
              checked={category.sort === option.mode}
              onchange={() => onsort(option.mode)}
            >
            {t(option.label)}
          </label>
        {/each}
        <button
          type="button"
          popovertarget="category-menu-{category.id}"
          popovertargetaction="hide"
          onclick={() => moveCategory(-1)}
        >
          {t("moveBefore")}
        </button>
        <button
          type="button"
          popovertarget="category-menu-{category.id}"
          popovertargetaction="hide"
          onclick={() => moveCategory(1)}
        >
          {t("moveAfter")}
        </button>
        <button type="button" popovertarget="category-menu-{category.id}" popovertargetaction="hide" onclick={remove}>
          {t("deleteCategory")}
        </button>
      </div>
    </div>
  </header>

  <ul class="links" class:icons={showIcons}>
    {#each links as link (link.id)}
      <LinkItem
        {link}
        categoryId={category.id}
        {categories}
        {movable}
        {showIcons}
        {iconSource}
        {iconSize}
        {dragging}
        {ondragstart}
        {ondragend}
        ondrop={(linkId) => ondroplink(category.id, linkId)}
        onupdate={(linkId, title, href, targetCategoryId) => onupdatelink(linkId, title, href, targetCategoryId)}
        onicon={(svg) => onsetlinkicon(link.id, svg)}
        onremove={() => onremovelink(link.id)}
        onmove={(delta) => onmovelink(link.id, delta)}
      />
    {/each}
    {#if showIcons && !addingLink}
      <li class="icon-slot">{@render addToggle()}</li>
    {/if}
  </ul>

  {#if addingLink}
    <div class="add-link-panel" bind:this={addLinkPanel}>
      <form class="add-link" onsubmit={addLinkFromForm}>
        <input
          use:focusOnMount
          bind:value={newTitle}
          placeholder={t("titleLabel")}
          aria-label={t("linkTitleLabel")}
          autocomplete="off"
          onkeydown={cancelAddOnEscape}
        >
        <input
          bind:value={newHref}
          placeholder={t("linkAddressPlaceholder")}
          aria-label={t("linkAddressLabel")}
          required
          autocomplete="off"
          onkeydown={cancelAddOnEscape}
        >
        <button type="submit" aria-label={t("addLinkTo", [category.name])}>{t("add")}</button>
        <button type="button" aria-label={t("cancelNewLink")} onclick={cancelAddLink}>×</button>
        {#if addError}
          <p class="error" role="alert">{addError}</p>
        {/if}
      </form>
      <div class="add-link-import">
        <p class="import-title">{t("importBookmarks")}</p>
        <BookmarkImport {onimport} />
      </div>
    </div>
  {:else if !showIcons}
    {@render addToggle()}
  {/if}
</section>

<style>
.category {
  --category-opacity: var(--reveal-categories, 1);
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  grid-column: span var(--span, 1);
  gap: 0.5rem;
  padding: 0.75rem;
  border: 1px solid transparent;
  border-radius: var(--radius-large);
}

/* Icon view has no titles to widen a card, so each card fits its icon block.
   The span setting keeps its width as a floor. */
.category.icons {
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

/* Editing needs room for the form, not the icon row. */
.category.icons:has(:global(.link.editing)),
.category.icons:has(.add-link-panel) {
  width: min(var(--card-editing), 100%);
}

.category::before {
  content: "";
  position: absolute;
  inset: -1px;
  z-index: -1;
  border: 1px solid var(--border);
  border-radius: var(--radius-large);
  background: var(--surface);
  opacity: var(--category-opacity);
  transition: opacity var(--fade-duration) ease;
  pointer-events: none;
}

.category:hover,
.category:focus-within {
  --category-opacity: max(0.9, var(--reveal-categories, 1));
}

.width {
  width: auto;
  padding: 0.05rem 0.15rem;
  font-size: 0.7rem;
}

header {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  opacity: var(--category-opacity);
  transition: opacity var(--fade-duration) ease;
}

.name {
  flex: 1;
  overflow: hidden;
  border: 0;
  background: transparent;
  color: inherit;
  font-weight: 600;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.count {
  padding: 0 0.25rem;
  color: var(--text-faint);
  font-size: 0.75rem;
}

header > button,
.menu > button {
  border: 0;
  background: transparent;
  color: inherit;
  opacity: 0.65;
}

header > button:hover,
header > button:focus-visible,
.menu > button:hover,
.menu > button:focus-visible,
.menu:has(.menu-items:popover-open) > button {
  opacity: 1;
}

.category.dragging {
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

.category.drop-target::before {
  border-color: var(--text-faint);
  background: var(--surface-active);
}

.menu-items {
  position: fixed;
  inset: auto;
  top: anchor(bottom);
  right: anchor(right);
  margin: 0.25rem 0 0;
  min-width: 8rem;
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

.menu-heading {
  margin: 0.25rem 0.5rem 0.125rem;
  color: rgba(255, 255, 255, 0.5);
  font-size: 0.7rem;
}

.menu-field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.25rem 0.5rem;
}

.menu-radio {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.5rem;
  border-radius: var(--radius-x-small);
  cursor: pointer;
}

.menu-radio:hover,
.menu-radio:focus-within {
  background: var(--overlay-hover);
}

.menu-radio input {
  margin: 0;
  accent-color: AccentColor;
}

.menu-items button {
  padding: 0.35rem 0.5rem;
  border: 0;
  border-radius: var(--radius-x-small);
  background: transparent;
  color: inherit;
  text-align: left;
  white-space: nowrap;
}

.menu-items button:hover,
.menu-items button:focus-visible {
  background: var(--overlay-hover);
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
  gap: var(--icon-gap, 0.375rem);
}

.add-link-panel {
  display: grid;
  gap: 0.5rem;
  opacity: var(--category-opacity);
  transition: opacity var(--fade-duration) ease;
}

.add-link {
  display: grid;
  grid-template-columns: 1fr auto auto;
  gap: 0.375rem;
}

.add-link input:first-child {
  grid-column: 1 / -1;
}

.add-link-import {
  display: grid;
  gap: 0.5rem;
}

.import-title {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.85rem;
}

.add-link-toggle {
  align-self: center;
  width: 2.75rem;
  height: 2.75rem;
  border: 1px dashed rgba(255, 255, 255, 0.25);
  border-radius: 50%;
  background: transparent;
  color: inherit;
  font-size: 1.5rem;
  line-height: 1;
  opacity: var(--category-opacity);
  transition: opacity var(--fade-duration) ease;
}

.add-link-toggle:hover,
.add-link-toggle:focus-visible {
  border-color: rgba(255, 255, 255, 0.5);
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
  margin: 0;
  color: var(--danger);
  font-size: 0.8rem;
}

@media (prefers-reduced-motion: reduce) {
  .category::before,
  header,
  .add-link-panel,
  .add-link-toggle.icon {
    transition: none;
  }
}

@media (max-width: 720px) {
  .category {
    grid-column: auto;
  }
}
</style>
