<script lang="ts">
import { tick } from "svelte";
import type { RestoreMode } from "../backup/backup";
import { t } from "../i18n";
import type { ImportFolder } from "../import/bookmarks";
import { type Backup, PROFILE_IDS, type ProfileId, type Profiles, type Settings } from "../model/types";
import { loadEngines, type SearchEngine } from "../search/engines";
import { commitChange, type SettingsChange } from "./settings/change";
import "./settings.css";

const TABS = [
  { id: "visuals", label: "visuals" },
  { id: "content", label: "content" },
  { id: "data", label: "data" },
  { id: "about", label: "about" },
] as const;
type TabId = (typeof TABS)[number]["id"];

let {
  settings,
  profiles,
  current,
  manualGroups,
  bookmarkAccess,
  onchange,
  onsaveprofile,
  ondeleteprofile,
  onloadprofile,
  onimport,
  onbookmarksync,
  onexport,
  onrestore,
  onreset,
}: {
  settings: Settings;
  profiles: Profiles;
  current: { groups: number; links: number };
  manualGroups: { groups: number; links: number };
  bookmarkAccess: boolean;
  onchange: SettingsChange;
  onsaveprofile: (id: ProfileId) => Promise<boolean>;
  ondeleteprofile: (id: ProfileId) => Promise<boolean>;
  onloadprofile: (id: ProfileId) => void;
  onimport: (folders: ImportFolder[]) => Promise<string>;
  onbookmarksync: (folderId: string) => Promise<boolean>;
  onexport: () => void;
  onrestore: (backup: Backup, mode: RestoreMode) => Promise<string>;
  onreset: () => Promise<void>;
} = $props();

/** Only saved profiles get a button, so an untouched slot leaves no dead control on the page. */
const savedProfiles = $derived(PROFILE_IDS.filter((id) => profiles[id] !== undefined));

let dialog: HTMLDialogElement | undefined = $state();
let trigger: HTMLButtonElement | undefined = $state();
/** Today, refreshed on open so a panel left mounted overnight shows the right date. */
let previewDate = $state(new Date());
let engines = $state<SearchEngine[]>([]);
let activeTab = $state<TabId>("visuals");
/** Bumped on open so the active tab remounts and clears messages from the last visit. */
let openCount = $state(0);
/** Built on first open: a closed dialog would otherwise mount every control on every new tab. */
let mounted = $state(false);

async function open() {
  previewDate = new Date();
  openCount += 1;
  mounted = true;
  void loadEngines().then((list) => {
    engines = list;
  });
  // Mount the panel first so the modal focuses a control and has its title when it opens.
  await tick();
  if (dialog && !dialog.open) dialog.showModal();
}

function close() {
  dialog?.close();
}

/** Closing persists any slider value a release may have missed, then returns focus to the gear. */
function onDialogClose() {
  commitChange(settings, onchange);
  trigger?.focus();
}

function closeOnBackdrop(event: PointerEvent) {
  const target = dialog;
  if (!target || event.target !== target) return;
  const rect = target.getBoundingClientRect();
  const outside =
    event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  if (outside) close();
}

/** Arrow keys, Home and End move between tabs and select them, as the ARIA tabs pattern expects. */
function onTabKeydown(event: KeyboardEvent) {
  const index = TABS.findIndex((tab) => tab.id === activeTab);
  let next: number;
  switch (event.key) {
    case "ArrowRight":
      next = (index + 1) % TABS.length;
      break;
    case "ArrowLeft":
      next = (index - 1 + TABS.length) % TABS.length;
      break;
    case "Home":
      next = 0;
      break;
    case "End":
      next = TABS.length - 1;
      break;
    default:
      return;
  }
  event.preventDefault();
  const tab = TABS[next];
  activeTab = tab.id;
  document.getElementById(`settings-tab-${tab.id}`)?.focus();
}
</script>

<button
  class="trigger fade-in reveal"
  bind:this={trigger}
  type="button"
  aria-label={t("settings")}
  title={t("settings")}
  onclick={open}
>
  ⚙
</button>

{#if savedProfiles.length > 0}
  <div class="profiles reveal" role="group" aria-label={t("profiles")}>
    {#each savedProfiles as id (id)}
      <button
        type="button"
        class="profile"
        aria-label={t("profile", [String(id)])}
        title={t("profile", [String(id)])}
        onclick={() => onloadprofile(id)}
      >
        {id}
      </button>
    {/each}
  </div>
{/if}

<dialog
  bind:this={dialog}
  class="settings"
  aria-labelledby="settings-title"
  onpointerdown={closeOnBackdrop}
  onclose={onDialogClose}
>
  {#if mounted}
    <div class="panel">
      <header>
        <div class="title">
          <img src="./icons/icon.svg" alt="" width="24" height="24">
          <h2 id="settings-title">{t("settings")}</h2>
        </div>
        <button type="button" class="icon-button large" aria-label={t("closeSettings")} onclick={close}>×</button>
      </header>

      <div class="tabs" role="tablist" aria-label={t("settings")}>
        {#each TABS as tab (tab.id)}
          <button
            type="button"
            role="tab"
            id={`settings-tab-${tab.id}`}
            aria-selected={activeTab === tab.id}
            aria-controls={`settings-panel-${tab.id}`}
            tabindex={activeTab === tab.id ? 0 : -1}
            onclick={() => (activeTab = tab.id)}
            onkeydown={onTabKeydown}
          >
            {t(tab.label)}
          </button>
        {/each}
      </div>

      {#key openCount}
        {#if activeTab === "visuals"}
          {#await import("./settings/VisualsTab.svelte") then { default: VisualsTab }}
            <div class="tab-panel" role="tabpanel" id="settings-panel-visuals" aria-labelledby="settings-tab-visuals">
              <VisualsTab {settings} {onchange} />
            </div>
          {/await}
        {:else if activeTab === "content"}
          {#await import("./settings/ContentTab.svelte") then { default: ContentTab }}
            <div class="tab-panel" role="tabpanel" id="settings-panel-content" aria-labelledby="settings-tab-content">
              <ContentTab {settings} {onchange} {previewDate} {engines} />
            </div>
          {/await}
        {:else if activeTab === "data"}
          {#await import("./settings/DataTab.svelte") then { default: DataTab }}
            <div class="tab-panel" role="tabpanel" id="settings-panel-data" aria-labelledby="settings-tab-data">
              <DataTab
                {settings}
                {profiles}
                {current}
                {manualGroups}
                {bookmarkAccess}
                {onchange}
                {onsaveprofile}
                {ondeleteprofile}
                {onimport}
                {onbookmarksync}
                {onexport}
                {onrestore}
                {onreset}
              />
            </div>
          {/await}
        {:else}
          {#await import("./settings/AboutTab.svelte") then { default: AboutTab }}
            <div class="tab-panel" role="tabpanel" id="settings-panel-about" aria-labelledby="settings-tab-about">
              <AboutTab />
            </div>
          {/await}
        {/if}
      {/key}

      <footer>
        <button type="button" onclick={close}>{t("done")}</button>
      </footer>
    </div>
  {/if}
</dialog>

<style>
.trigger {
  position: fixed;
  top: var(--gear-inset);
  inset-inline-end: var(--gear-inset);
  z-index: var(--layer-settings);
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: var(--gear-size);
  height: var(--gear-size);
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: var(--surface);
  color: var(--text);
  font-size: 1.75rem;
  --reveal: var(--reveal-settings, 1);
}

/* Returning focus to the gear after a mouse close must not hold it at full opacity,
   but hover still has to lift it, so the pin yields while the pointer is over the gear. */
.trigger:focus-within:not(:hover) {
  opacity: var(--reveal);
}

.trigger:focus-visible {
  opacity: max(0.9, var(--reveal));
}

.profiles {
  position: fixed;
  top: calc(var(--gear-inset) + var(--gear-size) + 0.5rem);
  inset-inline-end: var(--gear-inset);
  z-index: var(--layer-settings);
  display: grid;
  justify-items: center;
  gap: var(--profile-gap);
  --reveal: var(--reveal-settings, 1);
}

.profile {
  display: grid;
  place-items: center;
  box-sizing: border-box;
  width: var(--gear-size);
  height: var(--gear-size);
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: var(--surface);
  color: var(--text);
  font-size: var(--font-ui);
}

.settings {
  /* Same page inset as the blocks; the motion scales from the gear's centre. */
  --content-inset: var(--page-inset);
  --gear-offset: calc(var(--gear-inset) + var(--gear-size) / 2 - var(--content-inset));
  position: fixed;
  inset-block-start: var(--content-inset);
  inset-block-end: auto;
  inset-inline-end: var(--content-inset);
  inset-inline-start: auto;
  box-sizing: border-box;
  width: min(44rem, calc(100vw - 2 * var(--content-inset)));
  height: auto;
  max-height: calc(100vh - 2 * var(--content-inset));
  margin: 0;
  padding: 0;
  overflow: auto;
  display: none;
  opacity: 0;
  transform: scale(0.4);
  transform-origin: calc(100% - var(--gear-offset)) var(--gear-offset);
  transition:
    opacity var(--fade-duration) ease,
    transform var(--fade-duration) ease,
    display var(--fade-duration) ease,
    overlay var(--fade-duration) ease;
  transition-behavior: allow-discrete;
}

:global(html[dir="rtl"]) .settings {
  transform-origin: var(--gear-offset) var(--gear-offset);
}

.settings[open] {
  display: block;
  opacity: var(--reveal-settings-panel, 1);
  transform: none;
}

/* Hover and keyboard focus reveal the panel, so a 0% setting cannot hide it while it is modal. */
.settings[open]:has(.panel:hover),
.settings[open]:has(.panel :focus-visible) {
  opacity: max(0.9, var(--reveal-settings-panel, 1));
}

@starting-style {
  .settings[open] {
    opacity: 0;
    transform: scale(0.4);
  }
}

@media (prefers-reduced-motion: reduce) {
  .settings {
    transition: none;
  }
}

.panel {
  position: relative;
  box-sizing: border-box;
  display: grid;
  align-content: start;
  gap: 0.9rem;
  padding: 1.25rem;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

header .title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

header img {
  width: 1.5rem;
  height: 1.5rem;
}

.tabs {
  display: flex;
  gap: 0.25rem;
  border-bottom: 1px solid var(--border);
}

.tabs button {
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--text-muted);
}

.tabs button:hover:not([aria-selected="true"]) {
  background: var(--overlay-hover);
}

.tabs button[aria-selected="true"] {
  border-bottom-color: var(--accent);
  color: var(--text);
}

.tab-panel {
  display: grid;
  gap: 0.9rem;
}

footer {
  display: flex;
  justify-content: end;
}

footer button {
  min-width: var(--button-min-width);
}

@media (prefers-reduced-motion: reduce) {
  .trigger,
  .profiles {
    transition: none;
  }
}
</style>
