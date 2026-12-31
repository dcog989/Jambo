<script lang="ts">
import { onDestroy } from "svelte";
import { t } from "../../i18n";
import { collectSyncFolders, type FolderOption, listFolders } from "../../import/bookmarks";
import { hasBookmarkAccess, readBookmarks, releaseBookmarkAccess, requestBookmarkAccess } from "../../platform/browser";
import { logger } from "../../platform/log";

let {
  folder,
  elidePaths,
  onsync,
  onelide,
  keepAccess,
}: {
  folder: string;
  elidePaths: boolean;
  onsync: (folderId: string) => Promise<boolean>;
  onelide: (elidePaths: boolean) => void;
  /** Another profile or a saved profile still needs the bookmark grant. */
  keepAccess: boolean;
} = $props();

let folders = $state<FolderOption[] | null>(null);
let currentPath = $state<string | null>(null);
let resolvingPath = $state(false);
let loading = $state(false);
let choosing = $state(false);
let error = $state<string | null>(null);

onDestroy(() => {
  if (!keepAccess && !folder) void releaseBookmarkAccess();
});

/** Resolve the stored folder id to its current path for display. */
$effect(() => {
  const id = folder;
  if (!id) {
    currentPath = null;
    resolvingPath = false;
    return;
  }

  resolvingPath = true;
  let cancelled = false;
  void (async () => {
    try {
      if (!(await hasBookmarkAccess())) return;
      const tree = await readBookmarks();
      if (cancelled) return;
      currentPath = collectSyncFolders(tree, id)?.[0]?.path ?? null;
    } catch (cause) {
      logger.warn("bookmarks", "could not resolve the synced folder", cause);
    } finally {
      if (!cancelled) resolvingPath = false;
    }
  })();

  return () => {
    cancelled = true;
  };
});

async function startChoose() {
  if (loading) return;
  error = null;
  choosing = true;
  loading = true;
  try {
    if (!(await requestBookmarkAccess())) {
      error = t("allowBookmarks");
      choosing = false;
      return;
    }
    const options = listFolders(await readBookmarks());
    if (options.length === 0) {
      error = t("noBookmarkFolders");
      choosing = false;
      return;
    }
    folders = options;
  } catch (cause) {
    logger.warn("bookmarks", "could not read bookmark folders", cause);
    error = t("couldNotReadBookmarks");
    choosing = false;
  } finally {
    loading = false;
  }
}

function cancelChoose() {
  folders = null;
  choosing = false;
  error = null;
  if (!keepAccess && !folder) void releaseBookmarkAccess();
}

async function choose(option: FolderOption) {
  if (loading) return;
  error = null;
  loading = true;
  try {
    if (!(await onsync(option.id))) {
      error = t("couldNotSyncBookmarks");
      return;
    }
    currentPath = option.path;
    folders = null;
    choosing = false;
  } catch (cause) {
    logger.warn("bookmarks", "could not sync the bookmark folder", cause);
    error = t("couldNotSyncBookmarks");
  } finally {
    loading = false;
  }
}

async function stop() {
  if (!confirm(t("stopBookmarkSyncConfirm"))) return;
  error = null;
  loading = true;
  try {
    if (!(await onsync(""))) {
      error = t("couldNotSyncBookmarks");
      return;
    }
    currentPath = null;
    folders = null;
    choosing = false;
  } catch (cause) {
    logger.warn("bookmarks", "could not stop syncing the bookmark folder", cause);
    error = t("couldNotSyncBookmarks");
  } finally {
    loading = false;
  }
}
</script>

<div class="bookmark-sync">
  <div class="synced-folder">
    <label for="synced-folder-path">{t("syncedBookmarkFolder")}</label>
    <div class="synced-control">
      <div class="picker">
        <input
          id="synced-folder-path"
          class="path-input"
          type="text"
          readonly
          value={folder
            ? (currentPath ?? (resolvingPath ? t("loading") : t("bookmarkFolderUnavailable")))
            : ""}
          placeholder={t("syncBookmarkFolder")}
          aria-label={t("syncedBookmarkFolder")}
          aria-expanded={choosing && folders !== null}
          aria-controls="synced-folder-list"
          disabled={loading}
          onclick={() => (choosing ? cancelChoose() : void startChoose())}
          onkeydown={(event) => {
            if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown") {
              event.preventDefault();
              if (!choosing) void startChoose();
            } else if (event.key === "Escape" && choosing) {
              cancelChoose();
            }
          }}
        >
        {#if choosing && folders}
          <div class="folders" id="synced-folder-list" role="listbox" aria-label={t("syncBookmarkFolder")}>
            {#each folders as option (option.id)}
              <button
                type="button"
                class="folder"
                role="option"
                aria-selected={option.id === folder}
                onclick={() => choose(option)}
                disabled={loading}
              >
                <span>{option.path}</span>
                <span class="count">{option.links}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
      {#if folder}
        <button
          type="button"
          class="destructive clear-folder"
          onclick={stop}
          disabled={loading}
          aria-label={t("stopBookmarkSync")}
          title={t("stopBookmarkSync")}
        >
          ×
        </button>
      {/if}
    </div>
  </div>

  <label class="option">
    <input
      type="checkbox"
      checked={elidePaths}
      onchange={(event) => onelide((event.currentTarget as HTMLInputElement).checked)}
    >
    <span>{t("bookmarkElidePaths")}</span>
  </label>

  {#if error}
    <p class="error" role="alert">{error}</p>
  {/if}
</div>

<style>
.bookmark-sync {
  display: grid;
  gap: 0.5rem;
}

.synced-folder {
  display: grid;
  gap: 0.25rem;
  margin: 0;
}

.synced-control {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.picker {
  position: relative;
  flex: 1;
  min-width: 0;
}

.path-input {
  width: 100%;
  cursor: pointer;
}

.bookmark-sync .clear-folder {
  justify-self: center;
  flex: none;
  width: 2rem;
  height: 2rem;
  min-width: 0;
  padding: 0;
  border-radius: 50%;
  font-size: 1rem;
  line-height: 1;
}

.folders {
  position: absolute;
  top: calc(100% + 0.25rem);
  inset-inline: 0;
  z-index: var(--layer-popover);
  display: grid;
  gap: 0.25rem;
  max-height: 12rem;
  overflow-y: auto;
  padding: 0.25rem;
  border: 1px solid var(--border);
  border-radius: 0.375rem;
  background: var(--surface);
}

.folder {
  justify-self: stretch;
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  min-width: 0;
  text-align: left;
}

.count {
  color: var(--text-muted);
}

.option {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}
</style>
