<script lang="ts">
import { onDestroy, tick } from "svelte";
import type { RestoreMode } from "../../backup/backup";
import { BackupTooLargeError, readJsonFile } from "../../backup/file";
import { plural, t } from "../../i18n";
import { parseBonjourr } from "../../import/bonjourr";
import type { ImportFolder } from "../../import/bookmarks";
import { type Backup, PROFILE_IDS, type ProfileId, type Profiles, type Settings } from "../../model/types";
import { parseBackup } from "../../model/validate";
import { downloadJson } from "../../platform/download";
import { clearLog, logFilename, logger, readLog } from "../../platform/log";
import { clearIconCache } from "../../storage/icons";
import BookmarkSync from "./BookmarkSync.svelte";
import Legend from "./Legend.svelte";

let {
  settings,
  profiles,
  current,
  bookmarkAccess,
  onchange,
  onsaveprofile,
  ondeleteprofile,
  onimport,
  onbookmarksync,
  onexport,
  onrestore,
  onreset,
}: {
  settings: Settings;
  profiles: Profiles;
  current: { groups: number; links: number };
  bookmarkAccess: boolean;
  onchange: (next: Settings, persist?: boolean) => void;
  onsaveprofile: (id: ProfileId) => Promise<boolean>;
  ondeleteprofile: (id: ProfileId) => Promise<boolean>;
  onimport: (folders: ImportFolder[]) => Promise<string>;
  onbookmarksync: (folderId: string) => Promise<boolean>;
  onexport: () => void;
  onrestore: (backup: Backup, mode: RestoreMode) => Promise<string>;
  onreset: () => Promise<void>;
} = $props();

let confirmDialog: HTMLDialogElement | undefined = $state();
let cancelButton: HTMLButtonElement | undefined = $state();
let pendingBackup = $state<Backup | null>(null);

let iconCacheMessage = $state<string | null>(null);
let backupMessage = $state<string | null>(null);
let backupError = $state<string | null>(null);
let restoring = $state(false);
let resetting = $state(false);
let resetMessage = $state<string | null>(null);
let resetError = $state<string | null>(null);
let logStatus = $state<string | null>(null);
let logError = $state<string | null>(null);
let profileMessage = $state<string | null>(null);
let savedProfile = $state<ProfileId | null>(null);
let savedTimer: ReturnType<typeof setTimeout> | undefined;

const SAVED_FEEDBACK_MS = 2000;

onDestroy(() => {
  if (savedTimer !== undefined) clearTimeout(savedTimer);
});

function clearSaved() {
  if (savedTimer !== undefined) {
    clearTimeout(savedTimer);
    savedTimer = undefined;
  }
  savedProfile = null;
}

/** Only saved slots get a delete button, so an empty slot leaves no dead control on the page. */
const savedProfiles = $derived(PROFILE_IDS.filter((id) => profiles[id] !== undefined));
const pendingLinks = $derived(pendingBackup?.board.groups.reduce((total, group) => total + group.links.length, 0) ?? 0);

async function clearIcons() {
  iconCacheMessage = null;
  try {
    await clearIconCache();
    iconCacheMessage = t("iconCacheCleared");
  } catch (error) {
    logger.warn("icon", "could not clear the icon cache", error);
    iconCacheMessage = t("couldNotClearIconCache");
  }
}

function toggleDebugLog(event: Event) {
  onchange({ ...settings, debugLog: (event.currentTarget as HTMLInputElement).checked });
}

async function exportLog() {
  logStatus = null;
  logError = null;

  try {
    const entries = await readLog();
    if (entries.length === 0) {
      logStatus = t("logEmpty");
      return;
    }

    downloadJson(JSON.stringify(entries, null, 2), logFilename());
    logStatus = t("logExported");
  } catch (error) {
    logger.error("diagnostics", "could not export the log", error);
    logStatus = t("couldNotExportLog");
  }
}

async function clearLogEntries() {
  logStatus = null;
  logError = null;

  try {
    await clearLog();
    logStatus = t("logCleared");
  } catch (error) {
    logger.warn("diagnostics", "could not clear the log", error);
    logError = t("couldNotClearLog");
  }
}

function exportBackup() {
  backupError = null;
  try {
    onexport();
    backupMessage = t("backupDownloaded");
  } catch (error) {
    logger.error("backup", "could not create the backup", error);
    backupError = error instanceof BackupTooLargeError ? error.message : t("couldNotCreateBackup");
  }
}

async function chooseImport(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  backupError = null;
  backupMessage = null;
  pendingBackup = null;
  try {
    const data = await readJsonFile(file);
    if (isJamboBackup(data)) {
      pendingBackup = parseBackup(data);
      await tick();
      confirmDialog?.showModal();
      cancelButton?.focus();
      return;
    }

    const folders = parseBonjourr(data);
    if (folders.length === 0) {
      backupError = t("noBonjourrLinks");
      return;
    }
    backupMessage = await onimport(folders);
  } catch (error) {
    logger.warn("backup", "could not read the import file", error);
    backupError = error instanceof Error ? error.message : t("couldNotReadBackup");
  } finally {
    input.value = "";
  }
}

function isJamboBackup(data: unknown): boolean {
  return typeof data === "object" && data !== null && (data as { app?: unknown }).app === "jambo";
}

async function restoreStaged(mode: RestoreMode) {
  if (!pendingBackup || restoring) return;

  restoring = true;
  backupMessage = null;
  backupError = null;
  try {
    const backup = pendingBackup;
    backupMessage = await onrestore(backup, mode);
    confirmDialog?.close();
  } catch (error) {
    // Keep the staged backup and the dialog open so the buttons can retry.
    logger.warn("backup", "could not restore the backup", error);
    backupError = error instanceof Error ? error.message : t("couldNotSaveRestored");
  } finally {
    restoring = false;
  }
}

function closeImport() {
  confirmDialog?.close();
}

function onImportClose() {
  pendingBackup = null;
}

async function reset() {
  if (!confirm(t("resetConfirm"))) return;

  resetting = true;
  resetError = null;
  resetMessage = null;
  iconCacheMessage = null;
  backupMessage = null;
  backupError = null;
  logStatus = null;
  logError = null;
  profileMessage = null;
  pendingBackup = null;
  try {
    await onreset();
    resetMessage = t("jamboReset");
  } catch (error) {
    logger.error("storage", "could not reset the data", error);
    resetError = t("couldNotReset");
  } finally {
    resetting = false;
  }
}

async function saveProfile(id: ProfileId) {
  profileMessage = null;
  if (!(await onsaveprofile(id))) return;
  clearSaved();
  savedProfile = id;
  savedTimer = setTimeout(() => {
    savedTimer = undefined;
    savedProfile = null;
  }, SAVED_FEEDBACK_MS);
}

async function deleteProfile(id: ProfileId) {
  profileMessage = null;
  clearSaved();
  if (!confirm(t("deleteProfileConfirm", [String(id)]))) return;
  if (await ondeleteprofile(id)) profileMessage = t("deletedProfile", [String(id)]);
}
</script>

<fieldset>
  <Legend title={t("diagnostics")} hint={t("diagnosticsHint")} />
  <label class="row">
    <span>{t("debugLogging")}</span>
    <input type="checkbox" checked={settings.debugLog} onchange={toggleDebugLog}>
  </label>
  <div class="backup-actions">
    <button type="button" onclick={exportLog}>{t("exportLog")}</button>
    <button type="button" onclick={clearLogEntries}>{t("clearLog")}</button>
  </div>
  {#if logStatus}
    <p class="hint" role="status">{logStatus}</p>
  {/if}
  {#if logError}
    <p class="error" role="alert">{logError}</p>
  {/if}
</fieldset>

<fieldset>
  <Legend title={t("cache")} hint={t("cacheHint")} />
  <div class="backup-actions">
    <button type="button" onclick={clearIcons}>{t("clearIconCache")}</button>
  </div>
  {#if iconCacheMessage}
    <p class="hint" role="status">{iconCacheMessage}</p>
  {/if}
</fieldset>

<fieldset>
  <Legend title={t("bookmarkSync")} hint={t("bookmarkSyncHint")} />
  <BookmarkSync
    folder={settings.bookmarkFolder}
    elidePaths={settings.bookmarkElidePaths}
    onsync={onbookmarksync}
    onelide={(elidePaths) => onchange({ ...settings, bookmarkElidePaths: elidePaths })}
    keepAccess={bookmarkAccess}
  />
</fieldset>

<fieldset>
  <Legend title={t("profiles")} hint={t("profilesHint")} />
  <div class="row profile-save">
    <span>{t("saveCurrentSettingsTo")}</span>
    <div class="backup-actions profile-actions">
      {#each PROFILE_IDS as id (id)}
        <button type="button" class={[{ saved: savedProfile === id }]} onclick={() => saveProfile(id)}>
          {savedProfile === id ? t("saved") : t("profile", [String(id)])}
        </button>
      {/each}
    </div>
  </div>
  {#if savedProfiles.length > 0}
    <div class="row profile-save">
      <span>{t("deleteSavedProfile")}</span>
      <div class="backup-actions profile-actions">
        {#each PROFILE_IDS as id (id)}
          {#if profiles[id]}
            <button
              type="button"
              class="destructive delete-profile"
              aria-label={t("deleteProfile", [String(id)])}
              title={t("deleteProfile", [String(id)])}
              onclick={() => deleteProfile(id)}
            >
              ×
            </button>
          {:else}
            <span aria-hidden="true"></span>
          {/if}
        {/each}
      </div>
    </div>
  {/if}
  {#if profileMessage}
    <p class="hint" role="status">{profileMessage}</p>
  {/if}
</fieldset>

<fieldset>
  <Legend title={t("backup")} hint={t("backupHint")} />
  <div class="backup-actions">
    <button type="button" onclick={exportBackup}>{t("exportSettings")}</button>
    <label class="file-action">
      {t("importSettings")}
      <input type="file" accept="application/json,.json" onchange={chooseImport}>
    </label>
  </div>
  {#if backupMessage}
    <p class="hint" role="status">{backupMessage}</p>
  {/if}
  {#if backupError && !pendingBackup}
    <p class="error" role="alert">{backupError}</p>
  {/if}
</fieldset>

<fieldset>
  <Legend title={t("reset")} hint={t("resetHint")} />
  <div class="backup-actions">
    <button type="button" class="destructive" onclick={reset} disabled={resetting}>{t("resetJambo")}</button>
  </div>
  {#if resetMessage}
    <p class="hint" role="status">{resetMessage}</p>
  {/if}
  {#if resetError}
    <p class="error" role="alert">{resetError}</p>
  {/if}
</fieldset>

<dialog bind:this={confirmDialog} class="confirm" aria-labelledby="import-confirm-title" onclose={onImportClose}>
  {#if pendingBackup}
    <h2 id="import-confirm-title">{t("importSettings")}</h2>
    <p class="hint">
      {t("backupSummary", [plural("groupCount", pendingBackup.board.groups.length), plural("linkCount", pendingLinks)])}
    </p>
    <p class="hint">
      {t("replaceConfirm", [plural("groupCount", current.groups), plural("linkCount", current.links)])}
    </p>
    {#if backupError}
      <p class="error" role="alert">{backupError}</p>
    {/if}
    <div class="backup-actions">
      <button type="button" class="destructive" onclick={() => restoreStaged("replace")} disabled={restoring}>
        {t("replace")}
      </button>
      <button type="button" onclick={() => restoreStaged("merge")} disabled={restoring}>{t("merge")}</button>
      <button type="button" bind:this={cancelButton} onclick={closeImport} disabled={restoring}>{t("cancel")}</button>
    </div>
  {/if}
</dialog>

<style>
.confirm {
  box-sizing: border-box;
  width: min(30rem, calc(100vw - 4rem));
}

.confirm[open] {
  display: grid;
  gap: 0.75rem;
}
</style>
