<script lang="ts">
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import BookmarkImport from "./BookmarkImport.svelte";

let {
  onadd,
  onimport,
}: { onadd: (title: string, href: string) => string | null; onimport: (folders: ImportFolder[]) => string } = $props();

let title = $state("");
let href = $state("");
let error = $state<string | null>(null);

function submit(event: SubmitEvent) {
  event.preventDefault();
  error = onadd(title, href);
  if (!error) {
    title = "";
    href = "";
  }
}
</script>

<main class="onboarding">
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
    <p class="import-title">{t("importBookmarks")}</p>
    <BookmarkImport {onimport} />
  </div>
</main>

<style>
.onboarding {
  display: grid;
  place-content: center;
  min-height: calc(100vh - 4rem);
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

input {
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
  width: min(22rem, 80vw);
  margin-top: 1rem;
}

.import-title {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.85rem;
  text-align: left;
}
</style>
