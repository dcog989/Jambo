<script lang="ts">
import { onDestroy } from "svelte";
import { plural, t } from "../../i18n";
import { collectSyncFolders, type FolderOption, listFolders } from "../../import/bookmarks";
import { hasBookmarkAccess, readBookmarks, releaseBookmarkAccess, requestBookmarkAccess } from "../../platform/browser";
import { logger } from "../../platform/log";

let {
  folder,
  elidePaths,
  manualGroups,
  onsync,
  onelide,
  keepAccess,
}: {
  folder: string;
  elidePaths: boolean;
  manualGroups: { groups: number; links: number };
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
let activeIndex = $state(-1);
let folderList: HTMLDivElement | undefined = $state();

const optionId = (index: number) => `synced-folder-option-${index}`;
const activeOptionId = $derived(choosing && folders && activeIndex >= 0 ? optionId(activeIndex) : undefined);

$effect(() => {
  if (!choosing || activeIndex < 0) return;
  const active = folderList?.children[activeIndex];
  if (active instanceof HTMLElement) active.scrollIntoView({ block: "nearest" });
});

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
    activeIndex = Math.max(
      0,
      options.findIndex((option) => option.id === folder),
    );
  } catch (cause) {
    logger.warn("bookmarks", "could not read bookmark folders", cause);
    error = t("couldNotReadBookmarks");
    choosing = false;
  } finally {
    loading = false;
  }
}

function cancelChoose() {
  if (loading) return;
  folders = null;
  choosing = false;
  activeIndex = -1;
  error = null;
  if (!keepAccess && !folder) void releaseBookmarkAccess();
}

function toggleChoose() {
  if (loading) return;
  if (choosing) cancelChoose();
  else void startChoose();
}

function moveActive(delta: number) {
  if (!folders || folders.length === 0) return;
  if (activeIndex < 0) activeIndex = delta > 0 ? 0 : folders.length - 1;
  else activeIndex = (activeIndex + delta + folders.length) % folders.length;
}

function onInputKeydown(event: KeyboardEvent) {
  if (event.key === "Escape" && choosing) {
    event.preventDefault();
    event.stopPropagation();
    cancelChoose();
    return;
  }
  if (loading) return;
  if (!choosing) {
    if (event.key === "Enter" || event.key === " " || event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      void startChoose();
    }
    return;
  }
  switch (event.key) {
    case "ArrowDown":
      event.preventDefault();
      moveActive(1);
      break;
    case "ArrowUp":
      event.preventDefault();
      moveActive(-1);
      break;
    case "Home":
      event.preventDefault();
      if (folders?.length) activeIndex = 0;
      break;
    case "End":
      event.preventDefault();
      if (folders?.length) activeIndex = folders.length - 1;
      break;
    case "Tab":
      cancelChoose();
      break;
    case "Enter": {
      event.preventDefault();
      const option = folders?.[activeIndex];
      if (option) void choose(option);
      break;
    }
  }
}

async function choose(option: FolderOption) {
  if (loading) return;
  if (option.id !== folder && manualGroups.groups > 0) {
    const groups = plural("groupCount", manualGroups.groups);
    const links = plural("linkCount", manualGroups.links);
    if (!confirm(t("replaceManualGroupsConfirm", [groups, links]))) return;
  }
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
    activeIndex = -1;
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
    activeIndex = -1;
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
          value={folder ? (currentPath ?? (resolvingPath ? t("loading") : t("bookmarkFolderUnavailable"))) : ""}
          placeholder={t("syncBookmarkFolder")}
          role="combobox"
          aria-label={t("syncedBookmarkFolder")}
          aria-expanded={choosing && folders !== null}
          aria-controls={choosing && folders ? "synced-folder-list" : undefined}
          aria-activedescendant={activeOptionId}
          aria-busy={loading}
          onclick={toggleChoose}
          onkeydown={onInputKeydown}
        >
        {#if choosing && folders}
          <div
            class="folders"
            id="synced-folder-list"
            role="listbox"
            aria-label={t("syncBookmarkFolder")}
            bind:this={folderList}
          >
            {#each folders as option, index (option.id)}
              <button
                type="button"
                id={optionId(index)}
                class={["folder", { active: index === activeIndex }]}
                role="option"
                aria-selected={option.id === folder}
                tabindex="-1"
                onmousedown={(event) => event.preventDefault()}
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
      <button
        type="button"
        class="field-clear"
        onclick={stop}
        disabled={loading || !folder}
        aria-label={t("stopBookmarkSync")}
        title={t("stopBookmarkSync")}
      >
        ×
      </button>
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
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin: 0;
}

.synced-control {
  display: flex;
  flex: 1;
  align-items: stretch;
  min-width: 0;
}

.picker {
  position: relative;
  flex: 1;
  min-width: 0;
}

.path-input {
  width: 100%;
  cursor: pointer;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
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

.folder.active {
  border-color: var(--control-border-hover);
  background: var(--surface-active);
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
