<script lang="ts">
import { onMount } from "svelte";
import { backupFilename, buildBackup, mergeBoard, type RestoreMode, serializeBackup } from "./backup/backup";
import Background from "./bg/Background.svelte";
import Particles from "./bg/Particles.svelte";
import type { WallpaperSample } from "./contrast/sample";
import { plural, t } from "./i18n";
import { type ImportFolder, mergeImports } from "./import/bookmarks";
import {
  type Alignment,
  type Backup,
  type Board,
  DEFAULT_BACKGROUND,
  defaultSettings,
  emptyBoard,
  type Settings,
} from "./model/types";
import { resetUsage } from "./model/usage.svelte.js";
import { parseBoard, parseSettings } from "./model/validate";
import BoardView from "./page/Board.svelte";
import { addCategory, addLink } from "./page/boardOps";
import Onboarding from "./page/Onboarding.svelte";
import SettingsPanel from "./page/SettingsPanel.svelte";
import { hasIconAccess, onStorageChanged, pageStorage, type StorageChange } from "./platform/browser";
import { clearLog, logger, setLoggingEnabled } from "./platform/log";
import Quote from "./quotes/Quote.svelte";
import { clearState, loadState, STORAGE_KEYS, saveBoard, saveSettings, saveState } from "./storage/state";
import { clearIconCache, clearWallpapers, deleteWallpaper, localImageNames } from "./storage/wallpapers";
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
  categories: board.categories.length,
  links: board.categories.reduce((total, category) => total + category.links.length, 0),
});
const pageStyle = $derived(
  `--reveal-categories: ${settings.reveal.categories};` +
    ` --reveal-links: ${settings.reveal.links};` +
    ` --reveal-clock: ${settings.reveal.clock};` +
    ` --reveal-quote: ${settings.reveal.quote};` +
    ` --reveal-weather: ${settings.reveal.weather};` +
    ` --reveal-settings: ${settings.reveal.settings};` +
    ` --reveal-settings-panel: ${settings.reveal.settingsPanel};` +
    ` --icon-size: ${settings.iconSize}rem;` +
    ` --clock-size: ${settings.clock.size};` +
    ` --weather-size: ${settings.weather.size};` +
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
    if (loaded.settings.iconSource === "duckduckgo" && !(await hasIconAccess())) {
      settings = { ...loaded.settings, iconSource: "monogram" };
      addError(t("iconAccessRevoked"));
      logger.warn("permissions", "icon access revoked");
    }
    stopSync = onStorageChanged(adoptExternalState);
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
 * Docks clock, weather and quote opposite the categories.
 * Top/bottom categories move the info blocks to the other edge; a vertically
 * centred board moves them to the opposite side. Top-right keeps 4.5rem
 * clearance for the settings button.
 */
function layoutVars({ horizontal, vertical }: Alignment): string {
  if (vertical === "top") {
    // A centred board leaves the add-category button in the bottom-left corner.
    const quoteLeft = horizontal === "centre" ? "4.5rem" : "1.5rem";
    return (
      ` --quote-top: auto; --quote-bottom: 1.5rem; --quote-left: ${quoteLeft}; --quote-right: auto;` +
      " --quote-origin: left bottom;" +
      " --widgets-top: auto; --widgets-bottom: 1.5rem; --widgets-left: auto; --widgets-right: 1.5rem;"
    );
  }
  if (vertical === "bottom") {
    return (
      " --quote-top: 1.5rem; --quote-bottom: auto; --quote-left: 1.5rem; --quote-right: auto;" +
      " --quote-origin: left top;" +
      " --widgets-top: 4.5rem; --widgets-bottom: auto; --widgets-left: auto; --widgets-right: 1.5rem;"
    );
  }
  if (horizontal === "left") {
    return (
      " --quote-top: 4.5rem; --quote-bottom: auto; --quote-left: auto; --quote-right: 1.5rem;" +
      " --quote-origin: right top;" +
      " --widgets-top: auto; --widgets-bottom: 1.5rem; --widgets-left: auto; --widgets-right: 1.5rem;"
    );
  }
  if (horizontal === "right") {
    return (
      " --quote-top: 1.5rem; --quote-bottom: auto; --quote-left: 1.5rem; --quote-right: auto;" +
      " --quote-origin: left top;" +
      " --widgets-top: auto; --widgets-bottom: 1.5rem; --widgets-left: 1.5rem; --widgets-right: auto;"
    );
  }
  // Bottom-left quote clears the new-category button.
  return (
    " --quote-top: auto; --quote-bottom: 1.5rem; --quote-left: 4.5rem; --quote-right: auto;" +
    " --quote-origin: left bottom;" +
    " --widgets-top: auto; --widgets-bottom: 1.5rem; --widgets-left: auto; --widgets-right: 1.5rem;"
  );
}

async function update(next: Board) {
  board = next;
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

function addFirstLink(title: string, href: string): string | null {
  try {
    const withCategory = addCategory(board, t("defaultCategoryName"));
    const category = withCategory.categories.at(-1);
    if (!category) return t("couldNotCreateCategory");
    update(addLink(withCategory, category.id, title, href));
    return null;
  } catch (error) {
    logger.warn("board", "could not add the first link", error);
    return error instanceof Error ? error.message : t("couldNotAddLink");
  }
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
  if (board.categories.length > 0) notice = message;
  return message;
}

async function exportBackup() {
  const background = settings.background;
  const localImages =
    background.type === "image" && background.source === "local"
      ? await localImageNames(background.imageIds)
      : [];
  const payload = serializeBackup(buildBackup(settings, board, localImages));
  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = backupFilename();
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
  let message = t("restoredCategories", [plural("categoryCount", backup.board.categories.length)]);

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
  await clearState(storage);
  await clearWallpapers();
  await clearIconCache();
  await clearLog();
}
</script>

<div class="shell" style:background-color={backgroundColour}>
  <Background settings={settings.background} onsample={(sample) => (wallpaperSample = sample)} />
  {#if settings.effect === "particles"}
    <Particles />
  {/if}
  <div class="page" style={pageStyle}>
    {#if errors.length > 0}
      <div class="errors" role="status">
        <div>
          {#each errors as error}
            <p>{error}</p>
          {/each}
        </div>
        <button type="button" aria-label={t("dismissMessages")} onclick={() => (errors = [])}>×</button>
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
      {#if board.categories.length === 0 && !boardFailed}
        <Onboarding
          onadd={addFirstLink}
          onimport={importFirstRun}
          onrestore={(backup) => restoreBackup(backup, "replace")}
        />
      {:else}
        <div class="board-area x-{settings.alignment.horizontal} y-{settings.alignment.vertical}">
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
}

.board-area {
  display: flex;
  flex: 1;
  --board-track-max: 22rem;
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
  right: var(--widgets-right, 1.5rem);
  bottom: var(--widgets-bottom, 1.5rem);
  left: var(--widgets-left, auto);
  z-index: var(--layer-widget);
  display: flex;
  align-items: end;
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
  color: #fef2f2;
}

.notice {
  background: #1f2937;
  color: #f9fafb;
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
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 1.25rem;
  line-height: 1;
}
</style>
