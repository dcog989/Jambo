<script lang="ts">
import { tick } from "svelte";
import { t } from "../i18n";
import {
  type BookmarkNode,
  collectImports,
  type FolderOption,
  type ImportFolder,
  listFolders,
  PATH_SEPARATOR,
} from "../import/bookmarks";
import { parseBookmarkHtml } from "../import/html";
import { readBookmarks, releaseBookmarkAccess, requestBookmarkAccess } from "../platform/browser";
import { logger } from "../platform/log";

let {
  onimport,
  keepAccess = false,
}: {
  onimport: (folders: ImportFolder[]) => Promise<string>;
  /** Keep the bookmark grant when live sync or a saved profile still needs it. */
  keepAccess?: boolean;
} = $props();

let tree = $state<BookmarkNode[] | null>(null);
let folders = $state<FolderOption[]>([]);
let selectedIds = $state<string[]>([]);
let message = $state<string | null>(null);
let error = $state<string | null>(null);
let loading = $state(false);
let foldersElement = $state<HTMLDivElement | null>(null);
let loadButton = $state<HTMLButtonElement | null>(null);

function showTree(next: BookmarkNode[], emptyMessage: string) {
  tree = next;
  folders = listFolders(next);
  selectedIds = folders.map((folder) => folder.id);
  if (folders.length === 0) error = emptyMessage;
}

async function loadFolders() {
  error = null;
  message = null;
  loading = true;

  try {
    if (!(await requestBookmarkAccess())) {
      error = t("allowBookmarks");
      return;
    }
    showTree(await readBookmarks(), t("noBookmarkFolders"));
  } catch (cause) {
    logger.warn("import", "could not read bookmarks", cause);
    error = t("couldNotReadBookmarks");
  } finally {
    loading = false;
    // The tree is in memory, so the one-off access does not outlive the read.
    if (!keepAccess) await releaseBookmarkAccess();
    // The load button is replaced by the list; keep keyboard focus in the panel.
    await tick();
    (foldersElement ?? loadButton)?.focus();
  }
}

async function loadFile(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  error = null;
  message = null;
  loading = true;
  try {
    showTree(parseBookmarkHtml(await file.text()), t("noBookmarksInFile"));
  } catch (cause) {
    logger.warn("import", "could not read the bookmark file", cause);
    error = t("couldNotReadBookmarkFile");
  } finally {
    input.value = "";
    loading = false;
    await tick();
    (foldersElement ?? loadButton)?.focus();
  }
}

function toggleFolder(id: string) {
  selectedIds = selectedIds.includes(id) ? selectedIds.filter((value) => value !== id) : [...selectedIds, id];
}

/** A folder inside a ticked one is imported with it, so its own tick cannot change the outcome. */
function coveredBy(folder: FolderOption): boolean {
  return folders.some(
    (parent) =>
      parent.id !== folder.id &&
      selectedIds.includes(parent.id) &&
      folder.path.startsWith(`${parent.path}${PATH_SEPARATOR}`),
  );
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
    await tick();
    loadButton?.focus();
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
    <div class="folders" role="group" aria-label={t("importBookmarks")} tabindex="-1" bind:this={foldersElement}>
      {#each folders as folder (folder.id)}
        {const covered = $derived(coveredBy(folder))}
        <label class="check">
          <input
            type="checkbox"
            checked={covered || selectedIds.includes(folder.id)}
            disabled={covered}
            onchange={() => toggleFolder(folder.id)}
          >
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
    <div class="actions">
      <button type="button" onclick={loadFolders} disabled={loading} bind:this={loadButton}>
        {loading ? t("loading") : t("loadBookmarkFolders")}
      </button>
      <label class="file-action">
        {t("loadBookmarkFile")}
        <input type="file" accept=".html,.htm,text/html" onchange={loadFile} disabled={loading}>
      </label>
    </div>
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
  margin-inline-start: auto;
  color: var(--text-muted);
  font-size: 0.75rem;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
</style>
