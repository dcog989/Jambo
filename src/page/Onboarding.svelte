<script lang="ts">
import { readBackupFile } from "../backup/file";
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import type { Backup, Settings } from "../model/types";
import { logger } from "../platform/log";
import BookmarkImport from "./BookmarkImport.svelte";
import BookmarkSync from "./settings/BookmarkSync.svelte";

let {
  settings,
  manualGroups,
  bookmarkAccess,
  onstart,
  onimport,
  onbookmarksync,
  onchange,
  onrestore,
}: {
  settings: Settings;
  manualGroups: { groups: number; links: number };
  /** Another active or saved profile needs the bookmark permission kept. */
  bookmarkAccess: boolean;
  onstart: () => void;
  onimport: (folders: ImportFolder[]) => Promise<string>;
  onbookmarksync: (folderId: string) => Promise<boolean>;
  onchange: (next: Settings, persist?: boolean) => void;
  onrestore: (backup: Backup) => Promise<string>;
} = $props();

let bookmarks = $state(false);
let syncBookmarks = $state(false);
let restoreError = $state<string | null>(null);

function toggleBookmarks() {
  bookmarks = !bookmarks;
  if (bookmarks) syncBookmarks = false;
}

function toggleBookmarkSync() {
  syncBookmarks = !syncBookmarks;
  if (syncBookmarks) bookmarks = false;
}

async function chooseBackup(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  restoreError = null;
  try {
    await onrestore(await readBackupFile(file));
  } catch (error) {
    logger.warn("backup", "could not import the backup", error);
    restoreError = error instanceof Error ? error.message : t("couldNotReadBackup");
  } finally {
    input.value = "";
  }
}
</script>

<main class="onboarding fade-in">
  <img class="logo" src="./icons/icon.svg" alt="" width="240" height="240">
  <h1>{t("onboardingHeading")}</h1>
  <div class="actions">
    <button type="button" class="action start" onclick={onstart}>{t("startDefaultPage")}</button>
    <label class="file-action action">
      {t("importSettings")}
      <input type="file" accept="application/json,.json" onchange={chooseBackup}>
    </label>
    <button type="button" class="action" onclick={toggleBookmarks} aria-expanded={bookmarks}>
      {t("importBookmarks")}
    </button>
    <button type="button" class="action" onclick={toggleBookmarkSync} aria-expanded={syncBookmarks}>
      {t("syncBookmarkFolderAction")}
    </button>
  </div>
  {#if restoreError}
    <p class="error" role="alert">{restoreError}</p>
  {/if}
  {#if bookmarks}
    <div class="bookmarks">
      <BookmarkImport {onimport} keepAccess={bookmarkAccess} />
    </div>
  {/if}
  {#if syncBookmarks}
    <div class="sync">
      <BookmarkSync
        folder={settings.bookmarkFolder}
        elidePaths={settings.bookmarkElidePaths}
        {manualGroups}
        onsync={onbookmarksync}
        onelide={(bookmarkElidePaths) => onchange({ ...settings, bookmarkElidePaths })}
        keepAccess={bookmarkAccess}
      />
    </div>
  {/if}
</main>

<style>
.onboarding {
  display: grid;
  place-content: center;
  justify-items: center;
  box-sizing: border-box;
  gap: 1.25rem;
  min-height: calc(100vh - 2 * var(--page-inset));
  max-width: 100%;
  overflow-x: clip;
  text-align: center;
}

.logo {
  width: clamp(9rem, 30vh, 15rem);
  height: auto;
  user-select: none;
}

h1 {
  margin: 0;
  font-size: clamp(1.4rem, 3vh, 2rem);
  font-weight: 600;
}

.actions {
  display: grid;
  gap: 0.5rem;
  width: min(18rem, 80vw);
}

.action {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-height: 2.5rem;
  border-radius: var(--radius-medium);
}

.start {
  border-color: var(--accent);
  font-weight: 600;
}

.error {
  max-width: min(24rem, 90vw);
}

.bookmarks,
.sync {
  width: min(24rem, 90vw);
  text-align: start;
}
</style>
