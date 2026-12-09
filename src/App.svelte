<script lang="ts">
import { onMount } from "svelte";
import { buildBackup, mergeBoard, type RestoreMode, restorableSettings, serializeBackup } from "./backup/backup";
import { assertBackupSize } from "./backup/file";
import Background from "./bg/Background.svelte";
import Effect from "./bg/Effect.svelte";
import { parseHex, readableAccent, rgbCss } from "./contrast/apca";
import { type WallpaperSample, type WidgetCorner, widgetRegion } from "./contrast/sample";
import { uiTheme, uiThemeStyle } from "./contrast/theme";
import { plural, t } from "./i18n";
import { type ImportFolder, mergeImports } from "./import/bookmarks";
import { possibleIconUrls } from "./model/icon";
import { starterBoard, starterSettings } from "./model/starter";
import {
  type Alignment,
  type Backup,
  type Board,
  defaultSettings,
  emptyBoard,
  PROFILE_IDS,
  type ProfileId,
  type Profiles,
  type Settings,
} from "./model/types";
import { pruneUsage, resetUsage } from "./model/usage.svelte.js";
import { parseBoard, parseProfiles, parseSettings } from "./model/validate";
import BoardView from "./page/Board.svelte";
import SettingsPanel from "./page/SettingsPanel.svelte";
import {
  hasIconAccess,
  onStorageChanged,
  pageStorage,
  releaseAllAccess,
  releaseUnusedAccess,
  requestIconAccess,
  requestSettingsAccess,
  type StorageChange,
} from "./platform/browser";
import { downloadJson } from "./platform/download";
import { datedFilename } from "./platform/filename";
import { clearLog, logger, setLoggingEnabled } from "./platform/log";
import { cachedTheme, rememberTheme } from "./platform/theme-cache";
import Quote from "./quotes/Quote.svelte";
import SearchBar from "./search/SearchBar.svelte";
import {
  clearState,
  loadProfiles,
  loadState,
  STORAGE_KEYS,
  saveBoard,
  saveProfiles,
  saveSettings,
  saveState,
} from "./storage/state";
import { clearIconCache, clearWallpapers, deleteWallpaper, preloadIcons, pruneIcons } from "./storage/wallpapers";
import Clock from "./widgets/Clock.svelte";
import Weather from "./widgets/Weather.svelte";

/** The stored shell colour, so the first frame paints the theme instead of the default. */
const initialTheme = cachedTheme();
let board = $state<Board>(emptyBoard());
let settings = $state<Settings>(
  initialTheme ? { ...defaultSettings(), uiColor: initialTheme.uiColor } : defaultSettings(),
);
let profiles = $state<Profiles>({});
let ready = $state(false);
let boardFailed = $state(false);
let firstRun = $state(false);
let errors = $state<string[]>([]);
let notice = $state<string | null>(null);
/** A restored backup wants remote icons but this device has not granted access yet. */
let restoreAccess = $state(false);
let permissionDialog = $state<HTMLDialogElement>();
let wallpaperSample = $state<WallpaperSample | null>(null);
/** Read before the first render: a touch device must not show the stored reveal for a frame. */
const hoverQuery = typeof window === "undefined" ? undefined : window.matchMedia("(hover: none)");
let noHover = $state(hoverQuery?.matches ?? false);

const storage = pageStorage();
const theme = $derived(uiTheme(settings.uiColor));
const themeStyle = $derived(uiThemeStyle(theme));
const widgetColour = $derived(wallpaperSample?.widgets ?? settings.uiColor);

/** Mirrors the shell colour to localStorage so the next new tab paints it before settings load. */
let rememberedTheme = initialTheme;
$effect(() => {
  const next = { uiColor: settings.uiColor, background: rgbCss(theme.background) };
  if (rememberedTheme?.uiColor === next.uiColor && rememberedTheme.background === next.background) return;
  rememberedTheme = next;
  rememberTheme(next);
});

/** The page shows at overscroll, so the root and body follow the themed background too. */
$effect(() => {
  const background = rgbCss(theme.background);
  document.documentElement.style.backgroundColor = background;
  document.body.style.backgroundColor = background;
});

const currentCounts = $derived({
  groups: board.groups.length,
  links: board.groups.reduce((total, group) => total + group.links.length, 0),
});
const pageStyle = $derived(
  `--reveal-groups: ${reveal(settings.reveal.groups)};` +
    ` --reveal-clock: ${reveal(settings.reveal.clock)};` +
    ` --reveal-quote: ${reveal(settings.reveal.quote)};` +
    ` --reveal-search: ${reveal(settings.reveal.search)};` +
    ` --reveal-weather: ${reveal(settings.reveal.weather)};` +
    ` --reveal-settings: ${reveal(settings.reveal.settings)};` +
    ` --reveal-settings-panel: ${reveal(settings.reveal.settingsPanel)};` +
    ` --accent: ${settings.accent};` +
    ` --accent-text: ${rgbCss(readableAccent(parseHex(settings.accent), theme.surface))};` +
    ` --icon-size: ${settings.iconSize}rem;` +
    ` --board-track-max: ${settings.groupWidth}rem;` +
    ` --clock-size: ${settings.clock.size};` +
    ` --weather-size: ${settings.weather.size};` +
    ` --search-size: ${settings.search.size};` +
    layoutVars(settings.alignment),
);

/** Touch devices have no hover, so a low reveal setting would hide the page with no way back. */
function reveal(value: number): number {
  return noHover ? 1 : value;
}

$effect(() => {
  if (!hoverQuery) return;
  const update = () => (noHover = hoverQuery.matches);
  hoverQuery.addEventListener("change", update);
  return () => hoverQuery.removeEventListener("change", update);
});

$effect(() => {
  if (!permissionDialog) return;
  if (restoreAccess && !permissionDialog.open) permissionDialog.showModal();
  else if (!restoreAccess && permissionDialog.open) permissionDialog.close();
});

onMount(() => {
  // Subscribed before the read: a write from another tab between the read and the listener
  // would be lost on the next save. Changes during the read are adopted once it lands.
  let loadedState = false;
  let pending: Record<string, StorageChange> | undefined;
  const stopSync = onStorageChanged((changes) => {
    if (!loadedState) {
      pending = { ...pending, ...changes };
      return;
    }
    adoptExternalState(changes);
  });

  void (async () => {
    const started = performance.now();
    const loaded = await loadState(storage);
    setLoggingEnabled(loaded.settings.debugLog);
    board = loaded.board;
    settings = loaded.settings;
    boardFailed = loaded.boardFailed;
    firstRun = loaded.firstRun;
    errors = loaded.errors;
    for (const error of loaded.errors) logger.warn("storage", "load error", error);

    loadedState = true;
    if (pending) adoptExternalState(pending);
    pending = undefined;
    ready = true;
    performance.mark("jambo:ready");
    logger.info("app", "ready", `${Math.round(performance.now() - started)} ms`);

    // Off the first-paint path: the profile read and icon cache are not needed to draw the board.
    try {
      profiles = await loadProfiles(storage);
    } catch (error) {
      logger.warn("storage", "could not load profiles", error);
    }

    if (settings.iconSource === "remote" && !(await hasIconAccess())) {
      settings = { ...settings, iconSource: "monogram" };
      addError(t("iconAccessRevoked"));
      logger.warn("permissions", "icon access revoked");
      // Stored as well, or every load repeats the permission check and the warning.
      await saveSettings(storage, settings).catch((error) =>
        logger.warn("storage", "could not save the icon fallback", error),
      );
    }
    // Prune first so the preload reads only the icons the board still uses.
    pruneUsage(linkIds(board));
    await pruneBoardIcons(board);
    if (settings.iconSource === "remote") {
      await preloadIcons(boardIconUrls(board)).catch((error) =>
        logger.debug("icon", "could not preload the icon cache", error),
      );
    }
  })();

  return stopSync;
});

/** Adopts a board or settings write from another tab so a stale copy never overwrites it. */
function adoptExternalState(changes: Record<string, StorageChange>): void {
  const boardChange = changes[STORAGE_KEYS.board];
  if (boardChange) {
    if (boardChange.newValue === undefined) {
      replaceBoard(emptyBoard(), { adopt: true });
    } else {
      try {
        replaceBoard(parseBoard(boardChange.newValue), { adopt: true });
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

  const profilesChange = changes[STORAGE_KEYS.profiles];
  if (profilesChange) {
    profiles = profilesChange.newValue === undefined ? {} : parseProfiles(profilesChange.newValue);
  }
}

function addError(message: string): void {
  if (!errors.includes(message)) errors = [...errors, message];
}

const GAP = "var(--page-inset)";
/** Clears the settings button and the add-group button where they share an edge. */
const CLEARANCE = "4.5rem";

const SEARCH_BOTTOM =
  ` --search-top: auto; --search-bottom: ${GAP}; --search-left: 50%; --search-right: auto;` +
  " --search-shift: translateX(-50%);";
const SEARCH_TOP =
  ` --search-top: ${GAP}; --search-bottom: auto; --search-left: 50%; --search-right: auto;` +
  " --search-shift: translateX(-50%);";
const SEARCH_RIGHT =
  ` --search-top: 50%; --search-bottom: auto; --search-left: auto; --search-right: ${GAP};` +
  " --search-shift: translateY(-50%);";
const SEARCH_LEFT =
  ` --search-top: 50%; --search-bottom: auto; --search-left: ${GAP}; --search-right: auto;` +
  " --search-shift: translateY(-50%);";

const QUOTE_BOTTOM_LEFT = (left: string) =>
  ` --quote-top: auto; --quote-bottom: ${GAP}; --quote-left: ${left}; --quote-right: auto;` +
  " --quote-origin: left bottom;";
const QUOTE_TOP_LEFT =
  ` --quote-top: ${GAP}; --quote-bottom: auto; --quote-left: ${GAP}; --quote-right: auto;` +
  " --quote-origin: left top;";
const QUOTE_TOP_RIGHT =
  ` --quote-top: ${CLEARANCE}; --quote-bottom: auto; --quote-left: auto; --quote-right: ${GAP};` +
  " --quote-origin: right top;";

const WIDGETS: Record<WidgetCorner, string> = {
  bottomRight:
    ` --widgets-top: auto; --widgets-bottom: ${GAP}; --widgets-left: auto; --widgets-right: ${GAP};` +
    " --widgets-origin: right bottom;",
  bottomLeft:
    ` --widgets-top: auto; --widgets-bottom: ${GAP}; --widgets-left: ${GAP}; --widgets-right: auto;` +
    " --widgets-origin: left bottom;",
  topRight:
    ` --widgets-top: ${CLEARANCE}; --widgets-bottom: auto; --widgets-left: auto; --widgets-right: ${GAP};` +
    " --widgets-origin: right top;",
};

/** Widgets sit opposite the groups; a centred board leaves them bottom-right. */
function widgetCorner({ horizontal, vertical }: Alignment): WidgetCorner {
  if (vertical === "top") return "bottomRight";
  if (vertical === "bottom") return "topRight";
  if (horizontal === "right") return "bottomLeft";
  return "bottomRight";
}

/**
 * Docks clock, weather and quote opposite the groups.
 * Top/bottom groups move the info blocks to the other edge; a vertically
 * centred board moves them to the opposite side.
 * The search bar sits centred between the quote and the weather widgets.
 */
function layoutVars(alignment: Alignment): string {
  const { horizontal, vertical } = alignment;
  const widgets = WIDGETS[widgetCorner(alignment)];
  if (vertical === "top") {
    // A centred board leaves the add-group button in the bottom-left corner.
    return QUOTE_BOTTOM_LEFT(horizontal === "centre" ? CLEARANCE : GAP) + widgets + SEARCH_BOTTOM;
  }
  if (vertical === "bottom") return QUOTE_TOP_LEFT + widgets + SEARCH_TOP;
  if (horizontal === "left") return QUOTE_TOP_RIGHT + widgets + SEARCH_RIGHT;
  if (horizontal === "right") return QUOTE_TOP_LEFT + widgets + SEARCH_LEFT;
  return QUOTE_BOTTOM_LEFT(CLEARANCE) + widgets + SEARCH_BOTTOM;
}

/** Link ids of a board, for pruning usage counts. */
function linkIds(next: Board): Set<string> {
  return new Set(next.groups.flatMap((group) => group.links.map((link) => link.id)));
}

/** Replaces the board and drops the failure state and usage counts of the old one. */
function replaceBoard(next: Board, { clearErrors = false, adopt = false }: ReplaceBoardOptions = {}): void {
  board = next;
  boardFailed = false;
  if (clearErrors) errors = [];
  if (adopt && next.groups.length > 0) firstRun = false;
  pruneUsage(linkIds(next));
  void pruneBoardIcons(next);
}

interface ReplaceBoardOptions {
  /** Explicit replace/start/reset actions clear old messages; tab adoption keeps them. */
  clearErrors?: boolean;
  /** A board from another tab has passed the welcome screen; an empty one may be a reset. */
  adopt?: boolean;
}

/** Remote icon URLs any link on the board can still show. */
function boardIconUrls(next: Board): Set<string> {
  const urls = new Set<string>();
  for (const group of next.groups) {
    for (const link of group.links) {
      for (const url of possibleIconUrls(link.href)) urls.add(url);
    }
  }
  return urls;
}

/** Icon URLs depend only on the links' hrefs, so a rename or reorder can skip the whole scan. */
let prunedHrefs: string | null = null;

/** Drops cached icons for links that no longer exist; failures expire on the next load. */
async function pruneBoardIcons(next: Board): Promise<void> {
  const hrefs = [...new Set(next.groups.flatMap((group) => group.links.map((link) => link.href)))].sort().join("\n");
  if (hrefs === prunedHrefs) return;

  prunedHrefs = hrefs;
  try {
    await pruneIcons(boardIconUrls(next));
  } catch (error) {
    // Retry the scan on the next board change rather than trusting a failed prune.
    prunedHrefs = null;
    logger.debug("icon", "could not prune the icon cache", error);
  }
}

async function update(next: Board): Promise<boolean> {
  const previous = board;
  const wasFirstRun = firstRun;
  board = next;
  firstRun = false;
  try {
    await saveBoard(storage, next);
  } catch (error) {
    // Keep the board the user can still see on disk; a retry must merge against it.
    board = previous;
    firstRun = wasFirstRun;
    addError(t("couldNotSaveBoard"));
    logger.error("storage", "save board failed", error);
    return false;
  }
  pruneUsage(linkIds(next));
  void pruneBoardIcons(next);
  return true;
}

/** Applies a settings change; `persist` is false while a slider is still being dragged. */
async function updateSettings(next: Settings, persist = true) {
  const previous = settings;
  settings = next;
  // Not firstRun: the settings dialog flushes on close, which must not dismiss the welcome after a reset.
  setLoggingEnabled(next.debugLog);
  if (!persist) return;
  try {
    await saveSettings(storage, next);
    await discardUnusedWallpapers(previous.background, next.background);
    await releaseUnusedAccess(previous, next, profiles);
  } catch (error) {
    addError(t("couldNotSaveSettings"));
    logger.error("storage", "save settings failed", error);
  }
}

/** Wallpaper store keys a background keeps: local image ids or the cached daily picture. */
function wallpaperKeys(background: Settings["background"]): string[] {
  if (background.type !== "image") return [];
  return background.source === "local" ? background.imageIds : background.cached ? [background.cached.url] : [];
}

/** Stores the current settings under a numbered profile. */
async function saveProfile(id: ProfileId): Promise<boolean> {
  const previous = profiles[id];
  const next: Profiles = { ...profiles };
  next[id] = settings;
  try {
    await saveProfiles(storage, next);
    profiles = next;
    // The replaced profile no longer keeps its own wallpapers or host access alive.
    if (previous) {
      await discardUnusedWallpapers(previous.background, settings.background);
      await releaseUnusedAccess(previous, settings, next);
    }
    return true;
  } catch (error) {
    addError(t("couldNotSaveSettings"));
    logger.error("storage", "save profile failed", error);
    return false;
  }
}

/** Applies a saved profile as the current settings, with the same device checks as a restore. */
async function applyProfile(id: ProfileId): Promise<void> {
  const profile = profiles[id];
  if (!profile) return;

  // These permissions need the profile-button click, so ask before the update loses it.
  if (profile.iconSource === "remote" && !(await hasIconAccess())) {
    await requestIconAccess();
  }
  await requestSettingsAccess(profile);
  await updateSettings(await settingsForDevice(profile));
}

/** Deletes blobs the saved background and profiles no longer use; only after a successful save. */
async function discardUnusedWallpapers(previous: Settings["background"], next: Settings["background"]): Promise<void> {
  const kept = new Set(wallpaperKeys(next));
  for (const profile of Object.values(profiles)) {
    if (!profile) continue;
    for (const key of wallpaperKeys(profile.background)) kept.add(key);
  }
  const stale = wallpaperKeys(previous).filter((key) => !kept.has(key));
  await Promise.all(
    stale.map((key) =>
      deleteWallpaper(key).catch((error) => {
        logger.warn("wallpaper", "could not delete a replaced image", error);
      }),
    ),
  );
}

/** Seeds the default page from the onboarding, then persists it. */
function startDefaultPage(): void {
  replaceBoard(starterBoard(), { clearErrors: true });
  // Only a fresh install gets the starter look; a returning user keeps their settings.
  if (firstRun) {
    settings = starterSettings();
    setLoggingEnabled(settings.debugLog);
    firstRun = false;
  }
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

async function importSelected(folders: ImportFolder[]): Promise<string> {
  const result = mergeImports(board, folders);
  const message =
    result.skippedFolders > 0
      ? t("importSummaryFolders", [
          linkCount(result.added),
          linkCount(result.skipped),
          folderCount(result.skippedFolders),
        ])
      : t("importSummaryLinks", [linkCount(result.added), linkCount(result.skipped)]);
  if (result.added > 0 && !(await update(result.board))) throw new Error(t("couldNotSaveBoard"));
  return message;
}

async function importFirstRun(folders: ImportFolder[]): Promise<string> {
  const message = await importSelected(folders);
  if (board.groups.length > 0) notice = message;
  return message;
}

function exportBackup(): void {
  const text = serializeBackup(buildBackup(settings, board, profiles));
  assertBackupSize(new Blob([text]).size);
  downloadJson(text, datedFilename("jambo-backup"));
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

/** Settings this device has not consented to load remote icons from; the next load would disable them anyway. */
async function settingsForDevice(source: Settings): Promise<Settings> {
  if (source.iconSource === "remote" && !(await hasIconAccess())) {
    return { ...source, iconSource: "monogram" };
  }
  return source;
}

/** Restored settings, minus icons this device has not consented to load and the local image a backup cannot carry. */
async function restorableForDevice(source: Settings): Promise<Settings> {
  return settingsForDevice(restorableSettings(source));
}

/** Saved snapshots get the same device checks as the current settings. */
async function restorableProfilesForDevice(source: Profiles): Promise<Profiles> {
  const restored: Profiles = {};
  for (const id of PROFILE_IDS) {
    const profile = source[id];
    if (profile) restored[id] = await restorableForDevice(profile);
  }
  return restored;
}

async function restoreBackup(backup: Backup, mode: RestoreMode, offerAccess = false): Promise<string> {
  const previousSettings = settings;
  restoreAccess = false;
  const merged = mode === "merge" ? mergeBoard(board, backup.board) : null;
  const nextBoard = merged?.board ?? backup.board;
  // A merge adds groups only; the current settings, profiles and wallpaper stay as they are.
  const nextSettings = merged ? settings : await restorableForDevice(backup.settings);
  const nextProfiles = merged ? profiles : await restorableProfilesForDevice(backup.profiles);
  const message = merged
    ? t("importSummaryLinks", [linkCount(merged.added), linkCount(merged.skipped)])
    : t("restoredGroups", [plural("groupCount", backup.board.groups.length)]);

  // Save before swapping the screen, or a failed write leaves a board that reload will drop.
  try {
    await saveState(storage, nextSettings, nextBoard, merged ? undefined : nextProfiles);
  } catch (error) {
    addError(t("couldNotSaveRestored"));
    logger.error("storage", "save restored backup failed", error);
    throw new Error(t("couldNotSaveRestored"));
  }

  replaceBoard(nextBoard, { clearErrors: true });
  firstRun = false;
  if (!merged) {
    settings = nextSettings;
    profiles = nextProfiles;
    setLoggingEnabled(nextSettings.debugLog);
    wallpaperSample = null;
    await discardUnusedWallpapers(previousSettings.background, nextSettings.background);
    await releaseUnusedAccess(previousSettings, nextSettings, nextProfiles);
    // Firefox only prompts from a click, and the file picker's change event is not one.
    restoreAccess = offerAccess && backup.settings.iconSource === "remote" && !(await hasIconAccess());
  }

  return message;
}

/** Grants remote icon access from the confirmation dialog's click, then saves the restored choice. */
async function allowRestoreAccess(): Promise<void> {
  if (!restoreAccess) return;
  restoreAccess = false;
  permissionDialog?.close();

  if (settings.iconSource !== "monogram" || !(await requestIconAccess())) return;
  settings = { ...settings, iconSource: "remote" };
  await saveSettings(storage, settings).catch((error) => {
    addError(t("couldNotSaveSettings"));
    logger.error("storage", "save restored icon source failed", error);
  });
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
  replaceBoard(emptyBoard(), { clearErrors: true });
  firstRun = true;
  settings = defaultSettings();
  profiles = {};
  restoreAccess = false;
  wallpaperSample = null;
  setLoggingEnabled(false);
  resetUsage();
  clearLocalHousekeeping();
  await Promise.all([clearState(storage), clearWallpapers(), clearIconCache(), clearLog(), releaseAllAccess()]);
}
</script>

<div class="shell" style={themeStyle}>
  {#if settings.background.type === "diorama"}
    {#await import("./scene/Scene.svelte") then { default: Scene }}
      <Scene
        latitude={settings.weather.latitude}
        longitude={settings.weather.longitude}
        overSky={widgetCorner(settings.alignment) === "topRight"}
        code={settings.weather.cached?.code}
        wind={settings.weather.cached?.windKph}
        onsample={(sample) => (wallpaperSample = sample)}
      />
    {/await}
  {:else}
    <Background
      settings={settings.background}
      region={widgetRegion(widgetCorner(settings.alignment))}
      onsample={(sample) => (wallpaperSample = sample)}
      onupdate={(background) => updateSettings({ ...settings, background })}
    />
  {/if}
  {#if settings.background.type !== "diorama"}
    <Effect effect={settings.effect} />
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
          <button
            type="button"
            class="icon-button dismiss"
            aria-label={t("dismissMessages")}
            onclick={() => (errors = [])}
          >
            ×
          </button>
        </div>
      </div>
    {/if}

    {#if notice}
      <div class="notice" role="status">
        <p>{notice}</p>
        <button
          type="button"
          class="icon-button dismiss"
          aria-label={t("dismissMessage")}
          onclick={() => (notice = null)}
        >
          ×
        </button>
      </div>
    {/if}

    {#if ready}
      <SettingsPanel
        {settings}
        {profiles}
        current={currentCounts}
        onchange={updateSettings}
        onsaveprofile={saveProfile}
        onloadprofile={applyProfile}
        onimport={importSelected}
        onexport={exportBackup}
        onrestore={restoreBackup}
        onreset={resetAll}
      />
      <div class="chrome">
        <Quote settings={settings.quote} />
        {#if settings.search.enabled}
          <SearchBar settings={settings.search} onchange={(search) => updateSettings({ ...settings, search })} />
        {/if}
        <!-- Fade the block, not each widget: the weather link mounts after its fetch and would animate unseen. -->
        <div class="widgets fade-in">
          <Weather
            settings={settings.weather}
            background={widgetColour}
            hour12={settings.clock.hour12}
            onupdate={(weather) => updateSettings({ ...settings, weather })}
          />
          <Clock settings={settings.clock} background={widgetColour} />
        </div>
      </div>
      {#if firstRun && !boardFailed && board.groups.length === 0}
        {#await import("./page/Onboarding.svelte") then { default: Onboarding }}
          <Onboarding
            onstart={startDefaultPage}
            onimport={importFirstRun}
            onrestore={(backup) => restoreBackup(backup, "replace", true)}
          />
        {/await}
      {:else}
        <div class="board-area fade-in x-{settings.alignment.horizontal} y-{settings.alignment.vertical}">
          <BoardView {board} {settings} onchange={update} onimport={importSelected} />
        </div>
      {/if}
    {/if}
  </div>

  <dialog
    bind:this={permissionDialog}
    class="access-dialog"
    aria-labelledby="access-dialog-title"
    onclose={() => (restoreAccess = false)}
  >
    <h2 id="access-dialog-title">{t("remoteIconsTitle")}</h2>
    <p>{t("remoteIconsPrompt")}</p>
    <div class="access-actions">
      <button type="button" onclick={allowRestoreAccess}>{t("allow")}</button>
      <button type="button" onclick={() => permissionDialog?.close()}>{t("cancel")}</button>
    </div>
  </dialog>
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
  padding: var(--page-inset);
  accent-color: var(--accent-text, var(--accent));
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
  right: var(--widgets-right, var(--page-inset));
  bottom: var(--widgets-bottom, var(--page-inset));
  left: var(--widgets-left, auto);
  z-index: var(--layer-widget);
  display: flex;
  /* Box bottoms share the inset line, so weather and clock match the quote's bottom edge. */
  align-items: flex-end;
  /* The gap follows the widget size setting and text zoom, not the root size, so the 15%
     hover zoom expands into its own share of the gap instead of over the neighbour. */
  font-size: calc(1rem * max(var(--clock-size, 1), var(--weather-size, 1)));
  gap: 1.5em;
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
  background: var(--surface-raised);
  color: var(--text);
}

.errors p,
.notice p {
  margin: 0;
}

.errors p + p {
  margin-top: 0.25rem;
}

.errors .dismiss,
.notice .dismiss {
  font-size: 1.25rem;
  line-height: 1;
}

.errors .actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.errors .download {
  padding: 0.25rem 0.5rem;
  border: 0;
  background: transparent;
  font-size: 0.875rem;
  white-space: nowrap;
}

.access-dialog {
  box-sizing: border-box;
  width: min(28rem, calc(100vw - 4rem));
}

.access-dialog[open] {
  display: grid;
  gap: 0.75rem;
}

.access-dialog p {
  margin: 0;
}

.access-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

/* Below this the fixed corners no longer clear the board; the blocks flow at the bottom and share a line while they fit. */
@media (max-width: 1500px) {
  .chrome {
    position: fixed;
    right: var(--page-inset);
    bottom: var(--page-inset);
    left: var(--page-inset);
    z-index: var(--layer-widget);
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: flex-start;
    /* Same gap as the widgets keep between themselves, so a hover zoom clears the quote. */
    gap: calc(1.5rem * max(var(--clock-size, 1), var(--weather-size, 1)));
    /* The row spans the page width; only its blocks should catch clicks. */
    pointer-events: none;
  }

  .chrome .widgets {
    position: static;
    inset: auto;
    flex: 0 0 auto;
    flex-wrap: wrap;
    justify-content: flex-end;
    /* Keeps the weather and clock on the right on their own line after a wrap. */
    margin-left: auto;
    pointer-events: auto;
  }
}
</style>
