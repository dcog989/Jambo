<script lang="ts">
import { readBackupFile } from "../backup/file";
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import type { Backup } from "../model/types";
import { logger } from "../platform/log";
import BookmarkImport from "./BookmarkImport.svelte";

let {
  onadd,
  onimport,
  onrestore,
}: {
  onadd: (title: string, href: string) => string | null;
  onimport: (folders: ImportFolder[]) => string;
  onrestore: (backup: Backup) => string;
} = $props();

let title = $state("");
let href = $state("");
let error = $state<string | null>(null);
let restoreMessage = $state<string | null>(null);
let restoreError = $state<string | null>(null);

function submit(event: SubmitEvent) {
  event.preventDefault();
  error = onadd(title, href);
  if (!error) {
    title = "";
    href = "";
  }
}

async function chooseBackup(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  restoreMessage = null;
  restoreError = null;
  try {
    restoreMessage = onrestore(await readBackupFile(file));
  } catch (error) {
    logger.warn("backup", "could not read the backup", error);
    restoreError = error instanceof Error ? error.message : t("couldNotReadBackup");
  } finally {
    input.value = "";
  }
}
</script>

<main class="onboarding fade-in">
  <h1>{t("appName")}</h1>
  <p>{t("onboardingIntro")}</p>
  <form onsubmit={submit}>
    <label>
      {t("titleLabel")}
      <input bind:value={title} autocomplete="off">
    </label>
    <label>
      {t("addressLabel")}
      <input bind:value={href} placeholder={t("addressPlaceholder")} required autocomplete="off">
    </label>
    <button type="submit">{t("addLink")}</button>
    {#if error}
      <p class="error" role="alert">{error}</p>
    {/if}
  </form>
  <div class="import">
    <label class="file-row">
      <span>{t("importSettings")}</span>
      <input type="file" accept="application/json,.json" onchange={chooseBackup}>
    </label>
    {#if restoreMessage}
      <p class="hint" role="status">{restoreMessage}</p>
    {/if}
    {#if restoreError}
      <p class="error" role="alert">{restoreError}</p>
    {/if}
  </div>
  <div class="import">
    <p class="import-title">{t("importBookmarks")}</p>
    <BookmarkImport {onimport} />
  </div>
</main>

<style>
.onboarding {
  display: grid;
  place-content: center;
  box-sizing: border-box;
  min-height: calc(100vh - 4rem);
  max-width: 100%;
  overflow-x: clip;
  text-align: center;
}

h1 {
  margin: 0;
  font-size: 2rem;
  font-weight: 600;
}

p {
  margin: 0.5rem 0 1.5rem;
  color: var(--text-muted);
}

form {
  display: grid;
  gap: 0.75rem;
  width: min(22rem, 80vw);
  text-align: left;
}

label {
  display: grid;
  gap: 0.25rem;
  font-size: 0.85rem;
}

form input {
  box-sizing: border-box;
  width: 100%;
}

.error {
  margin: 0;
  color: var(--danger);
  font-size: 0.8rem;
}

.import {
  display: grid;
  gap: 0.5rem;
  min-width: 0;
  width: min(22rem, 80vw);
  margin-top: 1rem;
}

.file-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 0.75rem;
  text-align: left;
}

.file-row input {
  min-width: 0;
  max-width: 100%;
}

.import-title {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.85rem;
  text-align: left;
}

.hint {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.8rem;
  text-align: left;
}
</style>
