<script lang="ts">
import { onMount } from "svelte";
import { backupFilename, buildBackup, mergeBoard, type RestoreMode, serializeBackup } from "./backup/backup";
import Background from "./bg/Background.svelte";
import Dust from "./bg/Dust.svelte";
import Matrix from "./bg/Matrix.svelte";
import Rain from "./bg/Rain.svelte";
import Snow from "./bg/Snow.svelte";
import Spotlights from "./bg/Spotlights.svelte";
import type { WallpaperSample } from "./contrast/sample";
import { plural, t } from "./i18n";
import { type ImportFolder, mergeImports } from "./import/bookmarks";
import { starterBoard, starterSettings } from "./model/starter";
import {
  type Alignment,
  type Backup,
  type Board,
  DEFAULT_BACKGROUND,
  defaultSettings,
  emptyBoard,
  type Settings,
} from "./model/types";
import { pruneUsage, resetUsage } from "./model/usage.svelte.js";
import { parseBoard, parseSettings } from "./model/validate";
import BoardView from "./page/Board.svelte";
import Onboarding from "./page/Onboarding.svelte";
import SettingsPanel from "./page/SettingsPanel.svelte";
import { hasIconAccess, onStorageChanged, pageStorage, type StorageChange } from "./platform/browser";
import { datedFilename } from "./platform/filename";
import { clearLog, logger, setLoggingEnabled } from "./platform/log";
import Quote from "./quotes/Quote.svelte";
import SearchBar from "./search/SearchBar.svelte";
import { clearState, loadState, STORAGE_KEYS, saveBoard, saveSettings, saveState } from "./storage/state";
import { clearIconCache, clearWallpapers, deleteWallpaper, preloadIcons } from "./storage/wallpapers";
import Clock from "./widgets/Clock.svelte";
import Weather from "./widgets/Weather.svelte";

let board = $state<Board>(emptyBoard());
let settings = $state<Settings>(defaultSettings());
let ready = $state(false);
let boardFailed = $state(false);
let errors = $state<string[]>([]);
let notice = $state<string | null>(null);
let wallpaperSample = $state<WallpaperSample | null>(null);

const storage = pageStorage();

const backgroundColour = $derived(
  settings.background.type === "color" ? settings.background.color : DEFAULT_BACKGROUND,
);
const widgetColour = $derived(wallpaperSample?.widgets ?? backgroundColour);
const currentCounts = $derived({
  groups: board.groups.length,
  links: board.groups.reduce((total, group) => total + group.links.length, 0),
});
const pageStyle = $derived(
  `--reveal-groups: ${settings.reveal.groups};` +
    ` --reveal-links: ${settings.reveal.links};` +
    ` --reveal-clock: ${settings.reveal.clock};` +
    ` --reveal-quote: ${settings.reveal.quote};` +
    ` --reveal-search: ${settings.reveal.search};` +
    ` --reveal-weather: ${settings.reveal.weather};` +
    ` --reveal-settings: ${settings.reveal.settings};` +
    ` --reveal-settings-panel: ${settings.reveal.settingsPanel};` +
    ` --accent: ${settings.accent};` +
    ` --icon-size: ${settings.iconSize}rem;` +
    ` --board-track-max: ${settings.groupWidth}rem;` +
    ` --clock-size: ${settings.clock.size};` +
    ` --weather-size: ${settings.weather.size};` +
    ` --search-size: ${settings.search.size};` +
    layoutVars(settings.alignment),
);

onMount(() => {
  let stopSync: () => void = () => {};

  void (async () => {
    const loaded = await loadState(storage);
    setLoggingEnabled(loaded.settings.debugLog);
    board = loaded.board;
    settings = loaded.settings;
    boardFailed = loaded.boardFailed;
    errors = loaded.errors;
    for (const error of loaded.errors) logger.warn("storage", "load error", error);

    stopSync = onStorageChanged(adoptExternalState);
    // A write from another tab between the read above and this listener would be lost on the next save.
    if (!loaded.boardFailed) {
      try {
        const latest = await storage.get([STORAGE_KEYS.board, STORAGE_KEYS.settings]);
        adoptExternalState({
          [STORAGE_KEYS.board]: { newValue: latest[STORAGE_KEYS.board] },
          [STORAGE_KEYS.settings]: { newValue: latest[STORAGE_KEYS.settings] },
        });
      } catch (error) {
        logger.warn("storage", "could not re-read after listening for changes", error);
      }
    }

    if (settings.iconSource === "duckduckgo" && !(await hasIconAccess())) {
      settings = { ...settings, iconSource: "monogram" };
      addError(t("iconAccessRevoked"));
      logger.warn("permissions", "icon access revoked");
      // Stored as well, or every load repeats the permission check and the warning.
      await saveSettings(storage, settings).catch((error) =>
        logger.warn("storage", "could not save the icon fallback", error),
      );
    }
    // Icons come from memory on the first frame, so the board paints without a monogram flash.
    if (settings.iconSource === "duckduckgo") {
      await preloadIcons().catch((error) => logger.debug("icon", "could not preload the icon cache", error));
    }
    ready = true;
    logger.info("app", "ready");
  })();

  return () => stopSync();
});

/** Adopts a board or settings write from another tab so a stale copy never overwrites it. */
function adoptExternalState(changes: Record<string, StorageChange>): void {
  const boardChange = changes[STORAGE_KEYS.board];
  if (boardChange) {
    if (boardChange.newValue === undefined) {
      board = emptyBoard();
      boardFailed = false;
    } else {
      try {
        board = parseBoard(boardChange.newValue);
        boardFailed = false;
      } catch (error) {
        logger.warn("storage", "could not adopt the board from another tab", error);
      }
    }
  }

  const settingsChange = changes[STORAGE_KEYS.settings];
  if (settingsChange) {
    if (settingsChange.newValue === undefined) {
      settings = defaultSettings();
      setLoggingEnabled(false);
    } else {
      try {
        settings = parseSettings(settingsChange.newValue);
        setLoggingEnabled(settings.debugLog);
      } catch (error) {
        logger.warn("storage", "could not adopt settings from another tab", error);
      }
    }
  }
}

function addError(message: string): void {
  if (!errors.includes(message)) errors = [...errors, message];
}

/**
 * Docks clock, weather and quote opposite the groups.
 * Top/bottom groups move the info blocks to the other edge; a vertically
 * centred board moves them to the opposite side. Top-right keeps 4.5rem
 * clearance for the settings button.
 * The search bar sits centred between the quote and the weather widgets.
 */
function layoutVars({ horizontal, vertical }: Alignment): string {
  let search: string;
  if (vertical === "top" || (vertical === "centre" && horizontal === "centre")) {
    search =
      " --search-top: auto; --search-bottom: 2rem; --search-left: 50%; --search-right: auto;" +
      " --search-shift: translateX(-50%);";
  } else if (vertical === "bottom") {
    search =
      " --search-top: 2rem; --search-bottom: auto; --search-left: 50%; --search-right: auto;" +
      " --search-shift: translateX(-50%);";
  } else if (horizontal === "left") {
    search =
      " --search-top: 50%; --search-bottom: auto; --search-left: auto; --search-right: 2rem;" +
      " --search-shift: translateY(-50%);";
  } else {
    search =
      " --search-top: 50%; --search-bottom: auto; --search-left: 2rem; --search-right: auto;" +
      " --search-shift: translateY(-50%);";
  }

  if (vertical === "top") {
    // A centred board leaves the add-group button in the bottom-left corner.
    const quoteLeft = horizontal === "centre" ? "4.5rem" : "2rem";
    return (
      ` --quote-top: auto; --quote-bottom: 2rem; --quote-left: ${quoteLeft}; --quote-right: auto;` +
      " --quote-origin: left bottom;" +
      " --widgets-top: auto; --widgets-bottom: 2rem; --widgets-left: auto; --widgets-right: 2rem;" +
      " --widgets-origin: right bottom;" +
      search
    );
  }
  if (vertical === "bottom") {
    return (
      " --quote-top: 2rem; --quote-bottom: auto; --quote-left: 2rem; --quote-right: auto;" +
      " --quote-origin: left top;" +
      " --widgets-top: 4.5rem; --widgets-bottom: auto; --widgets-left: auto; --widgets-right: 2rem;" +
      " --widgets-origin: right top;" +
      search
    );
  }
  if (horizontal === "left") {
    return (
      " --quote-top: 4.5rem; --quote-bottom: auto; --quote-left: auto; --quote-right: 2rem;" +
      " --quote-origin: right top;" +
      " --widgets-top: auto; --widgets-bottom: 2rem; --widgets-left: auto; --widgets-right: 2rem;" +
      " --widgets-origin: right bottom;" +
      search
    );
  }
  if (horizontal === "right") {
    return (
      " --quote-top: 2rem; --quote-bottom: auto; --quote-left: 2rem; --quote-right: auto;" +
      " --quote-origin: left top;" +
      " --widgets-top: auto; --widgets-bottom: 2rem; --widgets-left: 2rem; --widgets-right: auto;" +
      " --widgets-origin: left bottom;" +
      search
    );
  }
  // Bottom-left quote clears the new-group button.
  return (
    " --quote-top: auto; --quote-bottom: 2rem; --quote-left: 4.5rem; --quote-right: auto;" +
    " --quote-origin: left bottom;" +
    " --widgets-top: auto; --widgets-bottom: 2rem; --widgets-left: auto; --widgets-right: 2rem;" +
    " --widgets-origin: right bottom;" +
    search
  );
}

async function update(next: Board) {
  board = next;
  pruneUsage(new Set(next.groups.flatMap((group) => group.links.map((link) => link.id))));
  try {
    await saveBoard(storage, next);
  } catch (error) {
    addError(t("couldNotSaveBoard"));
    logger.error("storage", "save board failed", error);
  }
}

async function updateSettings(next: Settings) {
  const previous = settings.background;
  settings = next;
  setLoggingEnabled(next.debugLog);
  try {
    await saveSettings(storage, next);
    await discardUnusedLocalImages(previous, next.background);
  } catch (error) {
    addError(t("couldNotSaveSettings"));
    logger.error("storage", "save settings failed", error);
  }
}

function localImageIds(background: Settings["background"]): string[] {
  return background.type === "image" && background.source === "local" ? background.imageIds : [];
}

/** Deletes blobs for local images the saved background no longer uses; only after a successful save. */
async function discardUnusedLocalImages(previous: Settings["background"], next: Settings["background"]): Promise<void> {
  const kept = new Set(localImageIds(next));
  const stale = localImageIds(previous).filter((id) => !kept.has(id));
  await Promise.all(
    stale.map((id) =>
      deleteWallpaper(id).catch((error) => {
        logger.warn("wallpaper", "could not delete a replaced image", error);
      }),
    ),
  );
}

/** Seeds the default page from the onboarding, then persists it. */
function startDefaultPage(): void {
  board = starterBoard();
  settings = starterSettings();
  wallpaperSample = null;
  void saveState(storage, settings, board).catch((error) => {
    addError(t("couldNotSaveBoard"));
    logger.error("storage", "save default page failed", error);
  });
}

function linkCount(count: number): string {
  return plural("linkCount", count);
}

function folderCount(count: number): string {
  return plural("folderCount", count);
}

function importSelected(folders: ImportFolder[]): string {
  const result = mergeImports(board, folders);
  if (result.added > 0) update(result.board);
  return result.skippedFolders > 0
    ? t("importSummaryFolders", [
        linkCount(result.added),
        linkCount(result.skipped),
        folderCount(result.skippedFolders),
      ])
    : t("importSummaryLinks", [linkCount(result.added), linkCount(result.skipped)]);
}

function importFirstRun(folders: ImportFolder[]): string {
  const message = importSelected(folders);
  if (board.groups.length > 0) notice = message;
  return message;
}

function exportBackup() {
  downloadJson(serializeBackup(buildBackup(settings, board)), backupFilename());
}

/** Offers the copy kept when the stored board could not be read back into the app. */
async function downloadRecovery() {
  try {
    const stored = await storage.get([STORAGE_KEYS.boardRecovery]);
    const copy = stored[STORAGE_KEYS.boardRecovery];
    if (copy === undefined) {
      addError(t("noRecoveryCopy"));
      return;
    }
    downloadJson(JSON.stringify(copy, null, 2), datedFilename("jambo-recovery"));
  } catch (error) {
    addError(t("couldNotDownloadRecovery"));
    logger.error("storage", "could not download the stored copy", error);
  }
}

function downloadJson(text: string, filename: string): void {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function restorableSettings(source: Settings): Settings {
  if (source.background.type === "image" && source.background.source === "local") {
    return { ...source, background: { type: "color", color: DEFAULT_BACKGROUND } };
  }
  return source;
}

function restoreBackup(backup: Backup, mode: RestoreMode): string {
  const previous = settings.background;
  const restored = restorableSettings(backup.settings);
  let nextBoard = backup.board;
  let message = t("restoredGroups", [plural("groupCount", backup.board.groups.length)]);

  if (mode === "merge") {
    const result = mergeBoard(board, backup.board);
    nextBoard = result.board;
    message = t("importSummaryLinks", [linkCount(result.added), linkCount(result.skipped)]);
  }

  board = nextBoard;
  settings = restored;
  wallpaperSample = null;
  void saveState(storage, restored, nextBoard)
    .then(() => discardUnusedLocalImages(previous, restored.background))
    .catch((error) => {
      addError(t("couldNotSaveRestored"));
      logger.error("storage", "save restored backup failed", error);
    });

  return message;
}

function clearLocalHousekeeping(): void {
  try {
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith("jambo.")) localStorage.removeItem(key);
    }
  } catch {
    // localStorage may be unavailable; extension storage is still cleared.
  }
}

async function resetAll(): Promise<void> {
  board = emptyBoard();
  settings = defaultSettings();
  boardFailed = false;
  wallpaperSample = null;
  setLoggingEnabled(false);
  resetUsage();
  clearLocalHousekeeping();
  await Promise.all([clearState(storage), clearWallpapers(), clearIconCache(), clearLog()]);
}
</script>

<div class="shell" style:background-color={backgroundColour}>
  <Background settings={settings.background} onsample={(sample) => (wallpaperSample = sample)} />
  {#if settings.effect === "dust"}
    <Dust />
  {:else if settings.effect === "spotlights"}
    <Spotlights />
  {:else if settings.effect === "matrix"}
    <Matrix />
  {:else if settings.effect === "rain"}
    <Rain />
  {:else if settings.effect === "snow"}
    <Snow />
  {/if}
  <div class="page" style={pageStyle}>
    {#if errors.length > 0}
      <div class="errors" role="status">
        <div>
          {#each errors as error}
            <p>{error}</p>
          {/each}
        </div>
        <div class="actions">
          {#if boardFailed}
            <button type="button" class="download" onclick={downloadRecovery}>{t("downloadRecovery")}</button>
          {/if}
          <button type="button" aria-label={t("dismissMessages")} onclick={() => (errors = [])}>×</button>
        </div>
      </div>
    {/if}

    {#if notice}
      <div class="notice" role="status">
        <p>{notice}</p>
        <button type="button" aria-label={t("dismissMessage")} onclick={() => (notice = null)}>×</button>
      </div>
    {/if}

    {#if ready}
      <SettingsPanel
        {settings}
        current={currentCounts}
        onchange={updateSettings}
        onimport={importSelected}
        onexport={exportBackup}
        onrestore={restoreBackup}
        onreset={resetAll}
      />
      <div class="widgets">
        <Weather
          settings={settings.weather}
          background={widgetColour}
          onupdate={(weather) => updateSettings({ ...settings, weather })}
        />
        <Clock settings={settings.clock} background={widgetColour} />
      </div>
      <Quote settings={settings.quote} />
      {#if settings.search.enabled}
        <SearchBar settings={settings.search} onchange={(search) => updateSettings({ ...settings, search })} />
      {/if}
      {#if board.groups.length === 0 && !boardFailed}
        <Onboarding
          onstart={startDefaultPage}
          onimport={importFirstRun}
          onrestore={(backup) => restoreBackup(backup, "replace")}
        />
      {:else}
        <div class="board-area fade-in x-{settings.alignment.horizontal} y-{settings.alignment.vertical}">
          <BoardView {board} {settings} onchange={update} onimport={importSelected} />
        </div>
      {/if}
    {/if}
  </div>
</div>

<style>
.shell {
  min-height: 100vh;
}

.page {
  position: relative;
  z-index: var(--layer-content);
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-height: 100vh;
  padding: 2rem;
  accent-color: var(--accent);
}

.board-area {
  display: flex;
  flex: 1;
}

.board-area.x-left {
  justify-content: flex-start;
}

.board-area.x-centre {
  justify-content: safe center;
}

.board-area.x-right {
  justify-content: flex-end;
}

.board-area.y-top {
  align-items: flex-start;
}

.board-area.y-centre {
  align-items: safe center;
}

.board-area.y-bottom {
  align-items: flex-end;
}

@media (max-width: 720px) {
  .board-area.x-centre,
  .board-area.x-right {
    justify-content: flex-start;
  }

  .board-area.y-centre,
  .board-area.y-bottom {
    align-items: flex-start;
  }
}

.widgets {
  position: fixed;
  top: var(--widgets-top, auto);
  right: var(--widgets-right, 2rem);
  bottom: var(--widgets-bottom, 2rem);
  left: var(--widgets-left, auto);
  z-index: var(--layer-widget);
  display: flex;
  /* Box bottoms share the inset line, so weather and clock match the quote's bottom edge. */
  align-items: flex-end;
  gap: 1rem;
}

.errors,
.notice {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1rem;
  padding: 0.75rem 1rem;
  border-radius: var(--radius-medium);
}

.errors {
  background: #7f1d1d;
  color: #ffffff;
}

.notice {
  background: #262626;
  color: #f2f2f2;
}

.errors p,
.notice p {
  margin: 0;
}

.errors p + p {
  margin-top: 0.25rem;
}

.errors button,
.notice button {
  padding: 0 0.25rem;
  border: 0;
  border-radius: var(--radius-small);
  background: transparent;
  color: inherit;
  font-size: 1.25rem;
  line-height: 1;
}

.errors button:hover,
.errors button:focus-visible,
.notice button:hover,
.notice button:focus-visible {
  background: var(--overlay-hover);
}

.errors .actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.errors .download {
  padding: 0.25rem 0.5rem;
  font-size: 0.875rem;
  white-space: nowrap;
}
</style>
