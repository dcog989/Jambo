<script lang="ts">
import { usesRemoteIcons } from "../backup/backup";
import { readBackupFile } from "../backup/file";
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import type { Backup } from "../model/types";
import { requestIconAccess, requestSettingsAccess } from "../platform/browser";
import { logger } from "../platform/log";
import BookmarkImport from "./BookmarkImport.svelte";

let {
  onstart,
  onimport,
  onrestore,
}: {
  onstart: () => void;
  onimport: (folders: ImportFolder[]) => Promise<string>;
  onrestore: (backup: Backup) => Promise<string>;
} = $props();

let bookmarks = $state(false);
let restoreMessage = $state<string | null>(null);
let restoreError = $state<string | null>(null);
/** Parsed backup waiting for the restore click that grants optional access. */
let pendingBackup = $state<Backup | null>(null);
let restoring = $state(false);

async function chooseBackup(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  restoreMessage = null;
  restoreError = null;
  pendingBackup = null;
  try {
    pendingBackup = await readBackupFile(file);
  } catch (error) {
    logger.warn("backup", "could not read the backup", error);
    restoreError = error instanceof Error ? error.message : t("couldNotReadBackup");
  } finally {
    input.value = "";
  }
}

/** Optional access needs a button click; the file chooser's change event is not a user action. */
async function restorePending() {
  const backup = pendingBackup;
  if (!backup || restoring) return;

  restoring = true;
  restoreMessage = null;
  restoreError = null;
  try {
    if (usesRemoteIcons(backup)) await requestIconAccess();
    await requestSettingsAccess(backup.settings);
    restoreMessage = await onrestore(backup);
    pendingBackup = null;
  } catch (error) {
    logger.warn("backup", "could not restore the backup", error);
    restoreError = error instanceof Error ? error.message : t("couldNotReadBackup");
  } finally {
    restoring = false;
  }
}
</script>

<main class="onboarding fade-in">
  <img class="logo" src="./icons/icon.svg" alt="" width="240" height="240">
  <h1>{t("onboardingHeading")}</h1>
  <div class="actions">
    <label class="file-action action">
      {t("importSettings")}
      <input type="file" accept="application/json,.json" onchange={chooseBackup}>
    </label>
    {#if pendingBackup}
      <button type="button" class="action" onclick={restorePending} disabled={restoring}>
        {t("restoreBackup")}
      </button>
    {/if}
    <button type="button" class="action" onclick={() => (bookmarks = !bookmarks)} aria-expanded={bookmarks}>
      {t("importBookmarks")}
    </button>
    <button type="button" class="action start" onclick={onstart}>{t("startDefaultPage")}</button>
  </div>
  {#if restoreMessage}
    <p class="hint" role="status">{restoreMessage}</p>
  {/if}
  {#if restoreError}
    <p class="error" role="alert">{restoreError}</p>
  {/if}
  {#if bookmarks}
    <div class="bookmarks">
      <BookmarkImport {onimport} />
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

.hint,
.error {
  max-width: min(24rem, 90vw);
}

.bookmarks {
  width: min(24rem, 90vw);
  text-align: left;
}
</style>
