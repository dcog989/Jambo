import {
  buildBackup,
  mergeBoard,
  type RestoreMode,
  restorableSettings,
  serializeBackup,
  usesRemoteIcons,
  usesRemoteIconsIn,
} from "../backup/backup";
import { assertBackupSize } from "../backup/file";
import type { WallpaperSample } from "../contrast/sample";
import { plural, t } from "../i18n";
import {
  detachSyncedGroups,
  type ImportFolder,
  mergeImports,
  removeSyncedGroups,
  syncBoard,
} from "../import/bookmarks";
import { possibleIconUrls } from "../model/icon";
import { starterBackup } from "../model/starter";
import {
  type Background,
  type Backup,
  type Board,
  defaultSettings,
  emptyBoard,
  PROFILE_IDS,
  type ProfileId,
  type Profiles,
  type Settings,
} from "../model/types";
import { pruneUsage, resetUsage } from "../model/usage.svelte.js";
import { parseBoard, parseProfiles, parseSettings } from "../model/validate";
import {
  hasBookmarkAccess,
  hasIconAccess,
  hasSettingsAccess,
  onStorageChanged,
  pageStorage,
  readBookmarks,
  releaseAllAccess,
  releaseBookmarkAccess,
  releaseIconAccess,
  releaseUnusedAccess,
  requestSettingsAccess,
  type StorageChange,
  usesBookmarksIn,
} from "../platform/browser";
import { downloadJson } from "../platform/download";
import { datedFilename } from "../platform/filename";
import { clearLocal } from "../platform/local";
import { clearLog, logger, setLoggingEnabled } from "../platform/log";
import type { CachedTheme } from "../platform/theme-cache";
import { clearIconCache, preloadIcons, pruneIcons } from "../storage/icons";
import {
  clearState,
  loadProfiles,
  loadState,
  STORAGE_KEYS,
  saveBoard,
  saveProfiles,
  saveSettings,
  saveState,
} from "../storage/state";
import { clearWallpapers, deleteWallpaper, unusedWallpaperKeys } from "../storage/wallpapers";

interface ReplaceBoardOptions {
  /** Explicit replace/start/reset actions clear old messages; tab adoption keeps them. */
  clearErrors?: boolean;
  /** A board from another tab has passed the welcome screen; an empty one may be a reset. */
  adopt?: boolean;
}

/**
 * Board, settings and profile lifecycle: load, cross-tab sync, persistence,
 * device consent, backup/restore and reset. The view owns layout and widgets.
 */
export class Session {
  board = $state<Board>(emptyBoard());
  settings = $state<Settings>(defaultSettings());
  profiles = $state<Profiles>({});
  ready = $state(false);
  boardFailed = $state(false);
  firstRun = $state(false);
  errors = $state<string[]>([]);
  notice = $state<string | null>(null);
  /** A restored backup wants remote icons but this device has not granted access yet. */
  restoreAccess = $state(false);
  /** Bumped when bookmark access may have been granted, so the page re-subscribes to bookmark events. */
  bookmarkAccessRevision = $state(0);
  wallpaperSample = $state<WallpaperSample | null>(null);

  private readonly storage = pageStorage();
  /** Icon URLs depend only on the links' hrefs, so a rename or reorder can skip the whole scan. */
  private prunedHrefs: string | null = null;
  /** Another tab's profile write was adopted, so the late first read must not undo it. */
  private profilesAdopted = false;
  /** A restored backup wants remote icons that this device has not granted yet. */
  private restoreIcons = false;
  /** A restored backup wants bookmark access that this device has not granted yet. */
  private restoreBookmarks = false;
  private bookmarksRefreshing = false;
  private bookmarksRefreshQueued = false;

  constructor(theme: CachedTheme | null) {
    if (theme) this.settings = { ...defaultSettings(), uiColor: theme.uiColor };
  }

  /** Loads stored state, then subscribes before the read so a concurrent write is adopted. */
  start(): () => void {
    // Subscribed before the read: a write from another tab between the read and the listener
    // would be lost on the next save. Changes during the read are adopted once it lands.
    let loadedState = false;
    let pending: Record<string, StorageChange> | undefined;
    const stopSync = onStorageChanged((changes) => {
      if (!loadedState) {
        pending = { ...pending, ...changes };
        return;
      }
      this.adoptExternalState(changes);
    });

    void (async () => {
      const started = performance.now();
      const loaded = await loadState(this.storage);
      setLoggingEnabled(loaded.settings.debugLog);
      this.board = loaded.board;
      this.settings = loaded.settings;
      this.boardFailed = loaded.boardFailed;
      this.firstRun = loaded.firstRun;
      this.errors = loaded.errors;
      for (const error of loaded.errors) logger.warn("storage", "load error", error);

      loadedState = true;
      if (pending) this.adoptExternalState(pending);
      pending = undefined;
      this.ready = true;
      performance.mark("jambo:ready");
      logger.info("app", "ready", `${Math.round(performance.now() - started)} ms`);

      // Off the first-paint path: the profile read and icon cache are not needed to draw the board.
      try {
        const profiles = await loadProfiles(this.storage);
        // A write adopted while the read was in flight is newer than its result.
        if (!this.profilesAdopted) this.profiles = profiles;
      } catch (error) {
        logger.warn("storage", "could not load profiles", error);
      }

      if (await this.needsIconConsent(this.settings)) {
        this.settings = { ...this.settings, iconSource: "monogram" };
        this.addError(t("iconAccessRevoked"));
        logger.warn("permissions", "icon access revoked");
        // Stored as well, or every load repeats the permission check and the warning.
        await saveSettings(this.storage, this.settings).catch((error) =>
          logger.warn("storage", "could not save the icon fallback", error),
        );
      }
      // Prune first so the preload reads only the icons the board still uses.
      await this.pruneBoardIcons(this.board);
      if (this.settings.iconSource === "remote") {
        await preloadIcons(this.boardIconUrls(this.board)).catch((error) =>
          logger.debug("icon", "could not preload the icon cache", error),
        );
      }
      if (this.settings.bookmarkFolder !== "") {
        if (await hasBookmarkAccess()) void this.refreshBookmarks();
        else this.addError(t("bookmarkAccessRevoked"));
      }
    })();

    return stopSync;
  }

  /** Adopts a board or settings write from another tab so a stale copy never overwrites it. */
  private adoptExternalState(changes: Record<string, StorageChange>): void {
    const boardChange = changes[STORAGE_KEYS.board];
    if (boardChange) {
      if (boardChange.newValue === undefined) {
        this.replaceBoard(emptyBoard(), { adopt: true });
      } else {
        try {
          this.replaceBoard(parseBoard(boardChange.newValue), { adopt: true });
        } catch (error) {
          logger.warn("storage", "could not adopt the board from another tab", error);
        }
      }
    }

    const settingsChange = changes[STORAGE_KEYS.settings];
    if (settingsChange) {
      if (settingsChange.newValue === undefined) {
        this.settings = defaultSettings();
        setLoggingEnabled(false);
      } else {
        try {
          this.settings = parseSettings(settingsChange.newValue);
          setLoggingEnabled(this.settings.debugLog);
        } catch (error) {
          logger.warn("storage", "could not adopt settings from another tab", error);
        }
      }
    }

    const profilesChange = changes[STORAGE_KEYS.profiles];
    if (profilesChange) {
      this.profilesAdopted = true;
      this.profiles = profilesChange.newValue === undefined ? {} : parseProfiles(profilesChange.newValue);
    }
  }

  addError(message: string): void {
    if (!this.errors.includes(message)) this.errors = [...this.errors, message];
  }

  clearErrors(): void {
    this.errors = [];
  }

  clearNotice(): void {
    this.notice = null;
  }

  /** Link ids of a board, for pruning usage counts. */
  private linkIds(next: Board): Set<string> {
    return new Set(next.groups.flatMap((group) => group.links.map((link) => link.id)));
  }

  /** Replaces the board and drops the failure state and usage counts of the old one. */
  private replaceBoard(next: Board, { clearErrors = false, adopt = false }: ReplaceBoardOptions = {}): void {
    this.board = next;
    this.boardFailed = false;
    if (clearErrors) this.errors = [];
    if (adopt && next.groups.length > 0) this.firstRun = false;
    pruneUsage(this.linkIds(next));
    void this.pruneBoardIcons(next);
  }

  /** Remote icon URLs any link on the board can still show. */
  private boardIconUrls(next: Board): Set<string> {
    const urls = new Set<string>();
    for (const group of next.groups) {
      for (const link of group.links) {
        for (const url of possibleIconUrls(link.href)) urls.add(url);
      }
    }
    return urls;
  }

  /** Drops cached icons for links that no longer exist; failures expire on the next load. */
  private async pruneBoardIcons(next: Board): Promise<void> {
    const hrefs = [...new Set(next.groups.flatMap((group) => group.links.map((link) => link.href)))].sort().join("\n");
    if (hrefs === this.prunedHrefs) return;

    this.prunedHrefs = hrefs;
    try {
      await pruneIcons(this.boardIconUrls(next));
    } catch (error) {
      // Retry the scan on the next board change rather than trusting a failed prune.
      this.prunedHrefs = null;
      logger.debug("icon", "could not prune the icon cache", error);
    }
  }

  update = async (next: Board, { report = true }: { report?: boolean } = {}): Promise<boolean> => {
    const previous = this.board;
    const wasFirstRun = this.firstRun;
    this.board = next;
    this.firstRun = false;
    try {
      await saveBoard(this.storage, next);
    } catch (error) {
      // Keep the board the user can still see on disk, unless a later edit or another tab's
      // board has already replaced it while the save ran.
      if (this.board === next) {
        this.board = previous;
        this.firstRun = wasFirstRun;
      }
      if (report) this.addError(t("couldNotSaveBoard"));
      logger.error("storage", "save board failed", error);
      return false;
    }
    pruneUsage(this.linkIds(next));
    void this.pruneBoardIcons(next);
    return true;
  };

  /** Binds the board to a bookmark folder mirror, replacing manual groups, or clears it and removes its groups. */
  setBookmarkFolder = async (folderId: string): Promise<boolean> => {
    if (folderId === this.settings.bookmarkFolder) {
      if (folderId && (await hasBookmarkAccess())) this.bookmarkAccessRevision += 1;
      return true;
    }
    if (folderId && !(await hasBookmarkAccess())) {
      this.addError(t("allowBookmarkSync"));
      return false;
    }

    let nextBoard: Board;
    if (folderId) {
      try {
        const tree = await readBookmarks();
        const synced = syncBoard(this.board, tree, folderId, this.settings.bookmarkElidePaths, true);
        if (!synced) {
          this.addError(t("bookmarkFolderMissing"));
          return false;
        }
        nextBoard = synced;
      } catch (error) {
        logger.warn("bookmarks", "could not read bookmarks", error);
        this.addError(t("couldNotReadBookmarks"));
        return false;
      }
    } else {
      nextBoard = removeSyncedGroups(this.board);
    }

    const nextSettings: Settings = { ...this.settings, bookmarkFolder: folderId };
    try {
      await saveState(this.storage, nextSettings, nextBoard);
    } catch (error) {
      logger.error("storage", "save bookmark sync failed", error);
      this.addError(t("couldNotSaveBoard"));
      return false;
    }

    const hadBookmarks = usesBookmarksIn(this.settings, this.profiles);
    this.settings = nextSettings;
    this.replaceBoard(nextBoard);
    if (folderId) this.bookmarkAccessRevision += 1;
    if (hadBookmarks && !usesBookmarksIn(nextSettings, this.profiles)) await releaseBookmarkAccess();
    return true;
  };

  /** Re-reads the bound folder after a bookmark change or when the page returns. */
  refreshBookmarks = async (): Promise<void> => {
    if (this.settings.bookmarkFolder === "") return;
    if (this.bookmarksRefreshing) {
      this.bookmarksRefreshQueued = true;
      return;
    }

    this.bookmarksRefreshing = true;
    try {
      do {
        this.bookmarksRefreshQueued = false;
        const folderId = this.settings.bookmarkFolder;
        if (!folderId || !(await hasBookmarkAccess())) continue;

        let tree: Awaited<ReturnType<typeof readBookmarks>>;
        try {
          tree = await readBookmarks();
        } catch (error) {
          logger.warn("bookmarks", "could not read bookmarks", error);
          continue;
        }
        if (this.settings.bookmarkFolder !== folderId) continue;

        const next = syncBoard(this.board, tree, folderId, this.settings.bookmarkElidePaths);
        if (!next) {
          // The bound folder disappeared; keep the links as ordinary groups and drop the binding.
          const nextSettings: Settings = { ...this.settings, bookmarkFolder: "" };
          const nextBoard = detachSyncedGroups(this.board);
          try {
            await saveState(this.storage, nextSettings, nextBoard);
            this.settings = nextSettings;
            this.replaceBoard(nextBoard);
            if (!usesBookmarksIn(nextSettings, this.profiles)) await releaseBookmarkAccess();
            this.addError(t("bookmarkFolderMissing"));
          } catch (error) {
            logger.warn("bookmarks", "could not clear the missing folder sync", error);
          }
          continue;
        }
        if (JSON.stringify(next) === JSON.stringify(this.board)) continue;
        await this.update(next, { report: false });
      } while (this.bookmarksRefreshQueued);
    } finally {
      this.bookmarksRefreshing = false;
    }
  };

  /** Applies a settings change; `persist` is false while a slider is still being dragged. */
  updateSettings = async (next: Settings, persist = true): Promise<void> => {
    const previous = this.settings;
    this.settings = next;
    // Not firstRun: the settings dialog flushes on close, which must not dismiss the welcome after a reset.
    setLoggingEnabled(next.debugLog);
    if (!persist) return;
    const unbindBookmarks = previous.bookmarkFolder !== "" && next.bookmarkFolder === "";
    const nextBoard = unbindBookmarks ? removeSyncedGroups(this.board) : null;
    try {
      if (nextBoard) await saveState(this.storage, next, nextBoard);
      else await saveSettings(this.storage, next);
      if (nextBoard) this.replaceBoard(nextBoard);
      await this.discardUnusedWallpapers([previous.background]);
      await releaseUnusedAccess(previous, next, this.profiles);
      if (usesBookmarksIn(previous, this.profiles) && !usesBookmarksIn(next, this.profiles)) {
        await releaseBookmarkAccess();
      }
      // Keep consent while any saved profile still loads remote icons, or switching back re-prompts.
      // A newer change may already have switched remote icons back on.
      if (
        this.settings.iconSource !== "remote" &&
        usesRemoteIconsIn(previous, this.profiles) &&
        !usesRemoteIconsIn(next, this.profiles)
      ) {
        await releaseIconAccess();
      }
      if (next.bookmarkFolder !== "" && previous.bookmarkElidePaths !== next.bookmarkElidePaths) {
        await this.refreshBookmarks();
      }
    } catch (error) {
      this.addError(t("couldNotSaveSettings"));
      logger.error("storage", "save settings failed", error);
    }
  };

  /** Stores the current page under a numbered profile. */
  saveProfile = async (id: ProfileId): Promise<boolean> => {
    const previous = this.profiles[id];
    const hadRemoteIcons = usesRemoteIconsIn(this.settings, this.profiles);
    const hadBookmarks = usesBookmarksIn(this.settings, this.profiles);
    const next: Profiles = { ...this.profiles };
    next[id] = { settings: this.settings, board: this.board };
    try {
      await saveProfiles(this.storage, next);
      this.profiles = next;
      // The replaced profile no longer keeps its own wallpapers or host access alive.
      if (previous) {
        await this.discardUnusedWallpapers([previous.settings.background]);
        await releaseUnusedAccess(previous.settings, this.settings, next);
      }
      if (hadBookmarks && !usesBookmarksIn(this.settings, next)) {
        await releaseBookmarkAccess();
      }
      // The overwritten profile may have been the last one loading remote icons.
      if (hadRemoteIcons && !usesRemoteIconsIn(this.settings, next)) {
        await releaseIconAccess();
      }
      return true;
    } catch (error) {
      this.addError(t("couldNotSaveSettings"));
      logger.error("storage", "save profile failed", error);
      return false;
    }
  };

  /** Removes a saved profile, releasing the images, hosts and icon consent only it needed. */
  deleteProfile = async (id: ProfileId): Promise<boolean> => {
    const previous = this.profiles[id];
    if (!previous) return false;
    const hadRemoteIcons = usesRemoteIconsIn(this.settings, this.profiles);
    const hadBookmarks = usesBookmarksIn(this.settings, this.profiles);
    const next: Profiles = { ...this.profiles };
    delete next[id];
    try {
      await saveProfiles(this.storage, next);
      this.profiles = next;
      const failedDeletes = await this.discardUnusedWallpapers([previous.settings.background]);
      if (failedDeletes > 0) this.addError(t("couldNotDeleteImage"));
      await releaseUnusedAccess(previous.settings, this.settings, next);
      if (hadBookmarks && !usesBookmarksIn(this.settings, next)) {
        await releaseBookmarkAccess();
      }
      // The deleted profile may have been the last one loading remote icons.
      if (hadRemoteIcons && !usesRemoteIconsIn(this.settings, next)) {
        await releaseIconAccess();
      }
      return true;
    } catch (error) {
      this.addError(t("couldNotSaveSettings"));
      logger.error("storage", "delete profile failed", error);
      return false;
    }
  };

  /** Applies a saved profile, with the same device checks as a restore. */
  applyProfile = async (id: ProfileId): Promise<void> => {
    const profile = this.profiles[id];
    if (!profile) return;

    const bookmarks = profile.settings.bookmarkFolder !== "";
    // The profile button's click is the gesture; ask once before any await loses it.
    const accessGranted = await requestSettingsAccess(
      profile.settings,
      profile.settings.iconSource === "remote",
      bookmarks,
    );
    if (bookmarks && accessGranted) this.bookmarkAccessRevision += 1;
    const bookmarksDenied = bookmarks && !accessGranted;
    let next = await this.settingsForDevice(profile.settings);
    if (bookmarksDenied) {
      next = { ...next, bookmarkFolder: "" };
      this.addError(t("allowBookmarkSync"));
    }
    // Profiles saved before boards were kept only restore their settings.
    if (!profile.board) {
      await this.updateSettings(next);
      return;
    }

    const previous = this.settings;
    const nextBoard = bookmarksDenied ? detachSyncedGroups(profile.board) : profile.board;
    try {
      await saveState(this.storage, next, nextBoard);
    } catch (error) {
      this.addError(t("couldNotSaveBoard"));
      logger.error("storage", "apply profile failed", error);
      return;
    }

    this.replaceBoard(nextBoard);
    this.firstRun = false;
    this.settings = next;
    setLoggingEnabled(next.debugLog);
    const failedDeletes = await this.discardUnusedWallpapers([previous.background]);
    if (failedDeletes > 0) this.addError(t("couldNotDeleteImage"));
    await releaseUnusedAccess(previous, next, this.profiles);
    if (usesBookmarksIn(previous, this.profiles) && !usesBookmarksIn(next, this.profiles)) {
      await releaseBookmarkAccess();
    }
    // Keep consent while any saved profile still loads remote icons, or switching back re-prompts.
    if (
      this.settings.iconSource !== "remote" &&
      usesRemoteIconsIn(previous, this.profiles) &&
      !usesRemoteIconsIn(next, this.profiles)
    ) {
      await releaseIconAccess();
    }
    if (next.bookmarkFolder !== "") void this.refreshBookmarks();
  };

  /** Deletes blobs no saved background uses any more; only after a successful save. Reports the failures. */
  private async discardUnusedWallpapers(candidates: Background[]): Promise<number> {
    // Every profile can pin an image the current settings no longer show.
    const keep = [
      this.settings.background,
      ...Object.values(this.profiles).flatMap((profile) => (profile ? [profile.settings.background] : [])),
    ];
    const failures = await Promise.all(
      unusedWallpaperKeys(candidates, keep).map((key) =>
        deleteWallpaper(key).then(
          () => false,
          (error) => {
            logger.warn("wallpaper", "could not delete a replaced image", error);
            return true;
          },
        ),
      ),
    );
    return failures.filter((isFailure) => isFailure).length;
  }

  /** Seeds the default page from the bundled backup, then persists it. */
  startDefaultPage = async (): Promise<void> => {
    try {
      await this.restoreBackup(starterBackup(), "replace");
    } catch (error) {
      this.addError(t("couldNotSaveBoard"));
      logger.error("storage", "save default page failed", error);
    }
  };

  private linkCount(count: number): string {
    return plural("linkCount", count);
  }

  private folderCount(count: number): string {
    return plural("folderCount", count);
  }

  importSelected = async (folders: ImportFolder[]): Promise<string> => {
    const result = mergeImports(this.board, folders);
    const message =
      result.skippedFolders > 0
        ? t("importSummaryFolders", [
            this.linkCount(result.added),
            this.linkCount(result.skipped),
            this.folderCount(result.skippedFolders),
          ])
        : t("importSummaryLinks", [this.linkCount(result.added), this.linkCount(result.skipped)]);
    // The importer shows the failure inline; a banner would repeat the same message.
    if (result.added > 0 && !(await this.update(result.board, { report: false }))) {
      throw new Error(t("couldNotSaveBoard"));
    }
    return message;
  };

  importFirstRun = async (folders: ImportFolder[]): Promise<string> => {
    const message = await this.importSelected(folders);
    if (this.board.groups.length > 0) this.notice = message;
    return message;
  };

  exportBackup = (): void => {
    const text = serializeBackup(buildBackup(this.settings, this.board, this.profiles));
    assertBackupSize(new Blob([text]).size);
    downloadJson(text, datedFilename("Jambo-backup"));
  };

  /** Offers the copy kept when the stored board could not be read back into the app. */
  downloadRecovery = async (): Promise<void> => {
    try {
      const stored = await this.storage.get([STORAGE_KEYS.boardRecovery]);
      const copy = stored[STORAGE_KEYS.boardRecovery];
      if (copy === undefined) {
        this.addError(t("noRecoveryCopy"));
        return;
      }
      downloadJson(JSON.stringify(copy, null, 2), datedFilename("jambo-recovery"));
    } catch (error) {
      this.addError(t("couldNotDownloadRecovery"));
      logger.error("storage", "could not download the stored copy", error);
    }
  };

  /** True when the settings want remote icons but this device has not consented to load them. */
  private async needsIconConsent(source: Settings): Promise<boolean> {
    return source.iconSource === "remote" && !(await hasIconAccess());
  }

  /** Settings this device has not consented to load remote icons from; the next load would disable them anyway. */
  private async settingsForDevice(source: Settings): Promise<Settings> {
    return (await this.needsIconConsent(source)) ? { ...source, iconSource: "monogram" } : source;
  }

  /** Restored settings, minus icons this device has not consented to load and the local image a backup cannot carry. */
  private async restorableForDevice(source: Settings): Promise<Settings> {
    return this.settingsForDevice(restorableSettings(source));
  }

  /** Saved snapshots keep their icon choice; applying one requests consent and falls back if denied. */
  private restorableProfiles(source: Profiles): Profiles {
    const restored: Profiles = {};
    for (const id of PROFILE_IDS) {
      const profile = source[id];
      if (!profile) continue;
      restored[id] = {
        settings: restorableSettings(profile.settings),
        ...(profile.board ? { board: profile.board } : {}),
      };
    }
    return restored;
  }

  restoreBackup = async (backup: Backup, mode: RestoreMode, offerAccess = false): Promise<string> => {
    const previousSettings = this.settings;
    const previousProfiles = this.profiles;
    this.restoreAccess = false;
    this.restoreIcons = false;
    this.restoreBookmarks = false;
    const merged = mode === "merge" ? mergeBoard(this.board, backup.board) : null;
    // The Replace button's click is the gesture; ask once for every host the backup needs.
    const askedAccess = !merged && !offerAccess;
    const accessGranted = askedAccess
      ? await requestSettingsAccess(
          backup.settings,
          usesRemoteIcons(backup),
          usesBookmarksIn(backup.settings, backup.profiles),
        )
      : true;
    const nextBoard = merged?.board ?? backup.board;
    // A merge adds groups only; the current settings, profiles and wallpaper stay as they are.
    const nextSettings = merged ? this.settings : await this.restorableForDevice(backup.settings);
    const nextProfiles = merged ? this.profiles : this.restorableProfiles(backup.profiles);
    const message = merged
      ? t("importSummaryLinks", [this.linkCount(merged.added), this.linkCount(merged.skipped)])
      : t("restoredGroups", [plural("groupCount", backup.board.groups.length)]);

    // Save before swapping the screen, or a failed write leaves a board that reload will drop.
    try {
      await saveState(this.storage, nextSettings, nextBoard, merged ? undefined : nextProfiles);
    } catch (error) {
      logger.error("storage", "save restored backup failed", error);
      if (askedAccess) await this.releaseRestoreAccess(backup, previousSettings, previousProfiles);
      throw new Error(t("couldNotSaveRestored"));
    }

    this.replaceBoard(nextBoard, { clearErrors: true });
    this.firstRun = false;
    if (!merged) {
      this.settings = nextSettings;
      this.profiles = nextProfiles;
      setLoggingEnabled(nextSettings.debugLog);
      this.wallpaperSample = null;
      // The replaced profiles take their images and host access with them.
      const failedDeletes = await this.discardUnusedWallpapers([
        previousSettings.background,
        ...Object.values(previousProfiles).flatMap((profile) => (profile ? [profile.settings.background] : [])),
      ]);
      if (failedDeletes > 0) this.addError(t("couldNotDeleteImage"));
      await releaseUnusedAccess(previousSettings, nextSettings, nextProfiles, previousProfiles);
      if (usesBookmarksIn(previousSettings, previousProfiles) && !usesBookmarksIn(nextSettings, nextProfiles)) {
        await releaseBookmarkAccess();
      }
      // The restored state no longer loads remote icons, so drop the consent it does not need.
      if (usesRemoteIconsIn(previousSettings, previousProfiles) && !usesRemoteIconsIn(nextSettings, nextProfiles)) {
        await releaseIconAccess();
      }
      // Browsers only prompt from a click, and the file picker's change event is not one.
      if (offerAccess) {
        this.restoreIcons = await this.needsIconConsent(backup.settings);
        this.restoreBookmarks = usesBookmarksIn(nextSettings, nextProfiles) && !(await hasBookmarkAccess());
        this.restoreAccess = this.restoreIcons || this.restoreBookmarks || !(await hasSettingsAccess(nextSettings));
      }
    }

    if (!merged && !offerAccess && accessGranted && nextSettings.bookmarkFolder !== "") {
      this.bookmarkAccessRevision += 1;
      void this.refreshBookmarks();
    }
    if (!accessGranted) this.addError(t("backupAccessDeclined"));

    return message;
  };

  /** A restore that failed must not keep hosts or icon consent it just asked for. */
  private async releaseRestoreAccess(
    backup: Backup,
    previousSettings: Settings,
    previousProfiles: Profiles,
  ): Promise<void> {
    await releaseUnusedAccess(backup.settings, previousSettings, previousProfiles);
    if (usesRemoteIcons(backup) && !usesRemoteIconsIn(previousSettings, previousProfiles)) {
      await releaseIconAccess();
    }
    if (usesBookmarksIn(backup.settings, backup.profiles) && !usesBookmarksIn(previousSettings, previousProfiles)) {
      await releaseBookmarkAccess();
    }
  }

  /** Grants the access a restored backup wants, from the confirmation dialog's click. */
  grantRestoreAccess = async (): Promise<void> => {
    if (!this.restoreAccess) return;
    this.restoreAccess = false;
    const icons = this.restoreIcons;
    this.restoreIcons = false;
    const bookmarks = this.restoreBookmarks;
    this.restoreBookmarks = false;

    if (!(await requestSettingsAccess(this.settings, icons, bookmarks))) {
      this.addError(t("backupAccessDeclined"));
      return;
    }
    if (bookmarks) this.bookmarkAccessRevision += 1;
    if (icons) {
      this.settings = { ...this.settings, iconSource: "remote" };
      await saveSettings(this.storage, this.settings).catch((error) => {
        this.addError(t("couldNotSaveSettings"));
        logger.error("storage", "save restored icon source failed", error);
      });
    }
    if (bookmarks && this.settings.bookmarkFolder !== "") void this.refreshBookmarks();
  };

  resetAll = async (): Promise<void> => {
    this.replaceBoard(emptyBoard(), { clearErrors: true });
    this.firstRun = true;
    this.settings = defaultSettings();
    this.profiles = {};
    this.restoreAccess = false;
    this.restoreIcons = false;
    this.restoreBookmarks = false;
    this.notice = null;
    this.wallpaperSample = null;
    setLoggingEnabled(false);
    resetUsage();
    clearLocal();
    await Promise.all([clearState(this.storage), clearWallpapers(), clearIconCache(), clearLog(), releaseAllAccess()]);
  };
}
