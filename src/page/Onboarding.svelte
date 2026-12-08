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

async function chooseBackup(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  restoreMessage = null;
  restoreError = null;
  try {
    const backup = await readBackupFile(file);
    // The file chooser is the gesture Firefox needs before any optional access request.
    if (usesRemoteIcons(backup)) await requestIconAccess();
    await requestSettingsAccess(backup.settings);
    restoreMessage = await onrestore(backup);
  } catch (error) {
    logger.warn("backup", "could not restore the backup", error);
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
    <label class="action">
      {t("importSettings")}
      <input type="file" accept="application/json,.json" onchange={chooseBackup}>
    </label>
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
  min-height: calc(100vh - 4rem);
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
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-height: 2.5rem;
  padding: 0.35rem 0.75rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-medium);
  background: var(--control-surface);
  cursor: pointer;
  transition:
    background-color var(--hover-duration) ease,
    border-color var(--hover-duration) ease;
}

.action:hover {
  border-color: var(--control-border-hover);
  background: var(--surface-active);
}

.action:has(input:focus-visible) {
  outline: 2px solid var(--accent-text, var(--accent));
  outline-offset: 2px;
}

.start {
  border-color: var(--accent);
  font-weight: 600;
}

/* The file input keeps the label keyboard-reachable without showing a native control. */
.action input[type="file"] {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.hint,
.error {
  max-width: min(24rem, 90vw);
  margin: 0;
}

.bookmarks {
  width: min(24rem, 90vw);
  text-align: left;
}

@media (prefers-reduced-motion: reduce) {
  .action {
    transition: none;
  }
}
</style>
