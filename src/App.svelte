<script lang="ts">
import { onMount } from "svelte";
import { layoutVars, widgetCorner } from "./app/layout";
import { Session } from "./app/session.svelte.js";
import Background from "./bg/Background.svelte";
import Effect from "./bg/Effect.svelte";
import Night from "./bg/Night.svelte";
import { isLightColour, parseHex, readableAccent, rgbCss } from "./contrast/apca";
import { widgetRegion } from "./contrast/sample";
import { uiTheme, uiThemeStyle } from "./contrast/theme";
import { isRtl, t } from "./i18n";
import { isBedtime, nextBedtimeChange } from "./model/bedtime";
import { isSyncedGroup, PROFILE_IDS } from "./model/types";
import BoardView from "./page/Board.svelte";
import SettingsPanel from "./page/SettingsPanel.svelte";
import { onBookmarksChanged, usesBookmarksIn } from "./platform/browser";
import { cachedTheme, rememberTheme } from "./platform/theme-cache";
import { onVisibilityChange } from "./platform/visibility";
import Quote from "./quotes/Quote.svelte";
import SearchBar from "./search/SearchBar.svelte";
import Clock from "./widgets/Clock.svelte";
import Weather from "./widgets/Weather.svelte";

/** The stored shell colour, so the first frame paints the theme instead of the default. */
const initialTheme = cachedTheme();
const session = new Session(initialTheme);
const settings = $derived(session.settings);
const board = $derived(session.board);
const profiles = $derived(session.profiles);
const ready = $derived(session.ready);
const boardFailed = $derived(session.boardFailed);
const firstRun = $derived(session.firstRun);
const errors = $derived(session.errors);
const notice = $derived(session.notice);
const restoreAccess = $derived(session.restoreAccess);
const wallpaperSample = $derived(session.wallpaperSample);
const profileCount = $derived(PROFILE_IDS.filter((id) => profiles[id] !== undefined).length);
/** Any active or saved profile mirrors a bookmark folder, so keep the grant across imports. */
const bookmarkAccess = $derived(usesBookmarksIn(settings, profiles));
const BOOKMARK_REFRESH_MS = 250;

let permissionDialog = $state<HTMLDialogElement>();
/** Read before the first render: a touch device must not show the stored reveal for a frame. */
const hoverQuery = window.matchMedia("(hover: none)");
let noHover = $state(hoverQuery.matches);

const theme = $derived(uiTheme(settings.uiColor));
const themeStyle = $derived(uiThemeStyle(theme));

/** Wall-clock time, refreshed at each bedtime boundary so the night view follows the schedule. */
let bedtimeNow = $state(Date.now());
const bedtime = $derived(isBedtime(settings.bedtime, new Date(bedtimeNow)));

/** The night sky is dark all over, so widgets over it always take light text. */
const NIGHT_WIDGET_COLOUR = "#0e1322";
/** Widgets over a wallpaper take their contrast from the sample; on the page they inherit the theme text. */
const widgetColour = $derived(bedtime ? NIGHT_WIDGET_COLOUR : (wallpaperSample?.widgets ?? null));
/** Rain uses dark streaks on a light backdrop and pale ones on a dark backdrop. */
const rainLight = $derived(
  isLightColour(wallpaperSample?.background ? parseHex(wallpaperSample.background) : theme.background),
);

/** Debounces bookmark events and refreshes when the bound folder or this tab returns. */
$effect(() => {
  const folder = settings.bookmarkFolder;
  // Re-subscribe after a restore prompts for access once the folder was already saved.
  void session.bookmarkAccessRevision;
  if (!ready || folder === "") return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void session.refreshBookmarks();
    }, BOOKMARK_REFRESH_MS);
  };
  const stopEvents = onBookmarksChanged(schedule);
  const stopVisibility = onVisibilityChange((visible) => {
    if (visible) schedule();
  });
  schedule();
  return () => {
    if (timer !== undefined) clearTimeout(timer);
    stopEvents();
    stopVisibility();
  };
});

/** Re-checks at the next start or end, and when the tab comes back into view after one passed. */
$effect(() => {
  const bed = settings.bedtime;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => {
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
  };
  const schedule = () => {
    clear();
    if (!bed.enabled || document.visibilityState !== "visible") return;
    timer = setTimeout(
      () => {
        bedtimeNow = Date.now();
        schedule();
      },
      nextBedtimeChange(bed, new Date()),
    );
  };
  const stopVisibility = onVisibilityChange((visible) => {
    if (visible) {
      bedtimeNow = Date.now();
      schedule();
    } else {
      clear();
    }
  });

  schedule();

  return () => {
    clear();
    stopVisibility();
  };
});

/** Mirrors the shell palette to localStorage so the next new tab paints it before settings load. */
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
  document.documentElement.style.colorScheme = theme.scheme;
});

const currentCounts = $derived({
  groups: board.groups.length,
  links: board.groups.reduce((total, group) => total + group.links.length, 0),
});
const manualCounts = $derived.by(() => {
  let groups = 0;
  let links = 0;
  for (const group of board.groups) {
    if (isSyncedGroup(group)) continue;
    groups += 1;
    links += group.links.length;
  }
  return { groups, links };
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
    ` --quote-size: ${settings.quote.size};` +
    layoutVars(settings.alignment, profileCount, isRtl()),
);

/** Touch devices have no hover, so a low reveal setting would hide the page with no way back. */
function reveal(value: number): number {
  return noHover ? 1 : value;
}

$effect(() => {
  const update = () => (noHover = hoverQuery.matches);
  hoverQuery.addEventListener("change", update);
  return () => hoverQuery.removeEventListener("change", update);
});

$effect(() => {
  if (!permissionDialog) return;
  if (restoreAccess && !permissionDialog.open) permissionDialog.showModal();
  else if (!restoreAccess && permissionDialog.open) permissionDialog.close();
});

onMount(() => session.start());
</script>

<div class={["shell", { bedtime }]} style={themeStyle}>
  {#if settings.background.type === "diorama"}
    {#await import("./scene/Scene.svelte") then { default: Scene }}
      <Scene
        latitude={settings.weather.latitude}
        longitude={settings.weather.longitude}
        overSky={widgetCorner(settings.alignment) === "topRight"}
        code={settings.weather.cached?.code}
        wind={settings.weather.cached?.windKph}
        onsample={(sample) => (session.wallpaperSample = sample)}
      />
    {/await}
  {:else}
    <Background
      settings={settings.background}
      region={widgetRegion(widgetCorner(settings.alignment))}
      onsample={(sample) => (session.wallpaperSample = sample)}
      onupdate={(background) => session.updateSettings({ ...settings, background })}
    />
  {/if}
  {#if bedtime}
    <!-- The night sky covers the wallpaper or diorama, behind the page and its ambient effect. -->
    <Night />
  {/if}
  {#if settings.background.type !== "diorama" && !bedtime}
    <Effect effect={settings.effect} light={rainLight} />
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
            <button type="button" class="download" onclick={() => session.downloadRecovery()}>
              {t("downloadRecovery")}
            </button>
          {/if}
          <button
            type="button"
            class="icon-button dismiss"
            aria-label={t("dismissMessages")}
            onclick={() => session.clearErrors()}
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
          onclick={() => session.clearNotice()}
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
        manualGroups={manualCounts}
        {bookmarkAccess}
        onchange={session.updateSettings}
        onsaveprofile={session.saveProfile}
        ondeleteprofile={session.deleteProfile}
        onloadprofile={session.applyProfile}
        onimport={session.importSelected}
        onbookmarksync={session.setBookmarkFolder}
        onexport={session.exportBackup}
        onrestore={session.restoreBackup}
        onreset={session.resetAll}
      />
      <div class="chrome">
        <Quote settings={settings.quote} />
        {#if settings.search.enabled}
          <SearchBar
            settings={settings.search}
            reveal={reveal(settings.reveal.search)}
            onchange={(search) => session.updateSettings({ ...settings, search })}
          />
        {/if}
        <!-- Fade the block, not each widget: the weather link mounts after its fetch and would animate unseen. -->
        <div class="widgets fade-in">
          <Weather
            settings={settings.weather}
            background={widgetColour}
            hour12={settings.clock.hour12}
            onupdate={(weather) => session.updateSettings({ ...settings, weather })}
          />
          <Clock
            settings={settings.clock}
            background={widgetColour}
            sunrise={settings.weather.cached?.sunrise}
            sunset={settings.weather.cached?.sunset}
          />
        </div>
      </div>
      {#if firstRun && !boardFailed && board.groups.length === 0}
        {#await import("./page/Onboarding.svelte") then { default: Onboarding }}
          <Onboarding
            {settings}
            manualGroups={manualCounts}
            {bookmarkAccess}
            onstart={session.startDefaultPage}
            onimport={session.importFirstRun}
            onbookmarksync={session.setBookmarkFolder}
            onchange={session.updateSettings}
            onrestore={(backup) => session.restoreBackup(backup, "replace", true)}
          />
        {/await}
      {:else}
        <div class="board-area fade-in x-{settings.alignment.horizontal} y-{settings.alignment.vertical}">
          <BoardView
            {board}
            {settings}
            {bookmarkAccess}
            onchange={session.update}
            onimport={session.importSelected}
            onmanualorder={() => session.updateSettings({ ...settings, sort: "manual" })}
          />
        </div>
      {/if}
    {/if}
  </div>

  {#if bedtime}
    <!-- Dimming keeps the widgets and text restful over the night sky; dialogs in the top layer stay clear. -->
    <div class="bedtime-dim" aria-hidden="true"></div>
  {/if}

  <dialog
    bind:this={permissionDialog}
    class="access-dialog"
    aria-labelledby="access-dialog-title"
    onclose={() => (session.restoreAccess = false)}
  >
    <h2 id="access-dialog-title">{t("backupAccessTitle")}</h2>
    <p>{t("backupAccessPrompt")}</p>
    <div class="access-actions">
      <button type="button" onclick={session.grantRestoreAccess}>{t("allow")}</button>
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
  justify-content: left;
}

.board-area.x-centre {
  justify-content: safe center;
}

.board-area.x-right {
  justify-content: right;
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

/* Keep the board, including its add-group button, beside the settings button rather than beneath it. */
.board-area.y-top {
  padding-inline-end: calc(var(--gear-size) + 1rem);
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
  background: var(--danger-surface-deep);
  color: var(--danger-text);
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

.access-dialog p {
  margin: 0;
}

.access-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

/* Below this the fixed corners no longer clear the board or keep the search clear of the quote; the blocks flow at the bottom and share a line while they fit. */
@media (max-width: 2000px) {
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
    margin-inline-start: auto;
    pointer-events: auto;
  }
}
</style>
