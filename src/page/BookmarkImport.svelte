<script lang="ts">
import { t } from "../i18n";
import {
  type BookmarkNode,
  collectImports,
  type FolderOption,
  type ImportFolder,
  listFolders,
} from "../import/bookmarks";
import { readBookmarks, requestBookmarkAccess } from "../platform/browser";
import { logger } from "../platform/log";

let { onimport }: { onimport: (folders: ImportFolder[]) => Promise<string> } = $props();

let tree = $state<BookmarkNode[] | null>(null);
let folders = $state<FolderOption[]>([]);
let selectedIds = $state<string[]>([]);
let message = $state<string | null>(null);
let error = $state<string | null>(null);
let loading = $state(false);

async function loadFolders() {
  error = null;
  message = null;
  loading = true;

  try {
    if (!(await requestBookmarkAccess())) {
      error = t("allowBookmarks");
      return;
    }
    tree = await readBookmarks();
    folders = listFolders(tree);
    selectedIds = folders.map((folder) => folder.id);
    if (folders.length === 0) error = t("noBookmarkFolders");
  } catch (cause) {
    logger.warn("import", "could not read bookmarks", cause);
    error = t("couldNotReadBookmarks");
  } finally {
    loading = false;
  }
}

function toggleFolder(id: string) {
  selectedIds = selectedIds.includes(id) ? selectedIds.filter((value) => value !== id) : [...selectedIds, id];
}

async function importFolders(ids: string[]) {
  if (!tree) return;
  error = null;

  const selected = collectImports(tree, ids);
  if (selected.length === 0) {
    error = t("selectAtLeastOneFolder");
    return;
  }

  try {
    message = await onimport(selected);
    tree = null;
    folders = [];
    selectedIds = [];
  } catch (cause) {
    logger.warn("import", "could not save the imported folders", cause);
    error = cause instanceof Error ? cause.message : t("couldNotUpdateBoard");
  }
}

function importAll() {
  void importFolders(folders.map((folder) => folder.id));
}

function importSelected() {
  void importFolders(selectedIds);
}
</script>

<div class="bookmark-import">
  {#if tree && folders.length > 0}
    <div class="folders">
      {#each folders as folder (folder.id)}
        <label class="check">
          <input type="checkbox" checked={selectedIds.includes(folder.id)} onchange={() => toggleFolder(folder.id)}>
          <span>{folder.path}</span>
          <span class="count">{folder.links}</span>
        </label>
      {/each}
    </div>
    <div class="actions">
      <button type="button" onclick={() => (selectedIds = folders.map((folder) => folder.id))}>{t("selectAll")}</button>
      <button type="button" onclick={() => (selectedIds = [])}>{t("selectNone")}</button>
      <button type="button" onclick={importAll}>{t("importAll")}</button>
      <button type="button" onclick={importSelected}>{t("importSelected")}</button>
    </div>
  {:else}
    <button type="button" onclick={loadFolders} disabled={loading}>
      {loading ? t("loading") : t("loadBookmarkFolders")}
    </button>
  {/if}
  {#if message}
    <p class="hint" role="status">{message}</p>
  {/if}
  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}
</div>

<style>
.bookmark-import {
  display: grid;
  gap: 0.5rem;
}

.bookmark-import > button {
  justify-self: start;
}

.bookmark-import button {
  min-width: var(--button-min-width);
}

.folders {
  display: grid;
  gap: 0.25rem;
  max-height: 12rem;
  overflow: auto;
}

.check .count {
  margin-left: auto;
  font-size: 0.75rem;
  opacity: 0.6;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
