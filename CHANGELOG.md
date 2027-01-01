# Changelog

Version history of notable project changes, using [conventional commits](https://www.conventionalcommits.org/):

- - -
## v0.19.0 - 2027-01-01
#### Features
- (**chrome**) add Chromium build and manual-install package - (fe982ad) - dcog989
- (**i18n**) add nine locales and RTL and plural support - (e01b511) - dcog989
- (**settings**) label the clock date control as date format - (3d745ad) - dcog989
- (**settings**) reorder Data tab - (05a62c3) - dcog989
- timestamp Jambo backup filenames - (ee3c5d3) - dcog989
#### Bug Fixes
- (**layout**) clear settings column in RTL - (d363811) - dcog989
- (**layout**) keep the board and widgets clear of the settings column - (f3599b5) - dcog989
- (**layout**) align page chrome to the page inset - (9521b78) - dcog989
- (**manifests**) raise minimum browser versions for CSS support - (b560874) - dcog989
- (**settings**) restore compact width of field clear buttons - (308ad30) - dcog989
#### Documentation
- (**readme**) add locale contribution instructions - (b9a8b7c) - dcog989
#### Tests
- (**i18n**) cover locale plural rules and catalogues - (c3fe165) - dcog989
#### Refactoring
- (**ui**) fold duplicated styles into the shared base - (5976c75) - dcog989
#### Style
- format existing files - (403351e) - dcog989

- - -

## v0.18.0 - 2026-12-31
#### Features
- (**board**) cap icon group width by its link count - (0ec74e5) - dcog989
- (**effects**) add bubbles, embers, fireworks, fog, leaves, starfield - (c0b3928) - dcog989
- (**links**) add show link count setting - (a9d6f2e) - dcog989
- (**rain**) widen opacity spread and add bright glints - (ac37b3d) - dcog989
- (**settings**) add inline clear buttons to fields - (f298dcd) - dcog989
- (**settings**) merge profile delete into save buttons - (53f8911) - dcog989
- (**settings**) place synced folder input beside its label - (2fdf8f3) - dcog989
- (**sync**) make bookmark folder sync replace manual groups - (924c5c1) - dcog989
#### Bug Fixes
- (**board**) hide new group button when bookmark sync is active - (638a33d) - dcog989
- (**fog**) type sprite pixels as ArrayBuffer-backed - (846125c) - dcog989
- (**settings**) give synced folder input combobox role - (df69f54) - dcog989
- (**weather**) label tomorrow's forecast entry as Tomorrow - (8094ec9) - dcog989
- correct v0.18.0 sync, weather and fog issues - (c0261f0) - dcog989
#### Tests
- (**bubbles**) account for popped duration in factory test - (7d6337b) - dcog989
#### Refactoring
- (**settings**) replace bookmark sync buttons with path input and clear button - (a67bd3d) - dcog989
#### Miscellaneous Chores
- (**bg**) format effect sources - (99a46eb) - dcog989
- (**deps**) bump taiki-e/install-action from 2.91.3 to 2.91.8 - (4c695b9) - dependabot[bot]
- updates - (f3a219f) - dcog989

- - -

## v0.17.0 - 2026-12-27
#### Features
- (**bookmarks**) live-sync a locked bookmark folder tree - (4bb8427) - dcog989
- (**rain**) vary streak lean, depth, length and opacity - (fb896af) - dcog989
- (**rain**) raise drop count with batched rendering and stronger light-backdrop contrast - (667b36d) - dcog989
#### Bug Fixes
- (**icons**) ignore failures from unloading tabs - (c14bca9) - dcog989
- (**matrix**) extend trail hold and fade duration - (68669d6) - dcog989
- (**settings**) align profile delete buttons and use round × controls - (a8ab481) - dcog989
#### Performance Improvements
- (**effects**) render ambient canvases at half resolution - (58a0d7d) - dcog989
- (**matrix**) bake glyph glow and blur into a sprite atlas - (d138fa9) - dcog989
#### Miscellaneous Chores
- updates - (b24a45b) - dcog989
- updates - (e6f350e) - dcog989

- - -

## v0.16.0 - 2026-12-22
#### Features
- (**weather**) label today's forecast entry as Today - (2d12fed) - dcog989
#### Refactoring
- migrate deprecated class directives, tags, and actions - (63bc5f8) - dcog989
#### Miscellaneous Chores
- (**deps**) bump taiki-e/install-action from 2.91.0 to 2.91.3 - (36b12a6) - dependabot[bot]
- updates - (99691fd) - dcog989
- updates - (3bf51a8) - dcog989
- updates, TS 7.1 - (d86714b) - dcog989

- - -

## v0.15.0 - 2026-12-17
#### Features
- (**bedtime**) speed up slowest meteor and mute icons - (129547c) - dcog989
- (**clock**) add optional clock link setting - (77eb0ea) - dcog989
- (**extension**) add toolbar action to open Jambo - (aa6ceda) - dcog989
- (**links**) use pen icon for link edit overlay - (faf7209) - dcog989
#### Documentation
- (**readme**) explain Firefox browsing activity permission - (3bdd430) - dcog989
#### Miscellaneous Chores
- (**deps**) bump taiki-e/install-action from 2.90.13 to 2.91.0 - (badf481) - dependabot[bot]
- updates, format - (e615000) - dcog989

- - -

## v0.14.0 - 2026-12-14
#### Features
- (**background**) add NOIRLab image of the week - (4604cd8) - dcog989
- (**background**) add ESA/Webb as an image source - (459be15) - dcog989
- (**bedtime**) replace the background with a twinkling night sky - (ba9badb) - dcog989
- (**settings**) add an icon + text link format - (886959b) - dcog989
- (**settings**) add size slider to quotes - (1d68622) - dcog989
#### Bug Fixes
- (**clock**) tint the 24-hour day warm and night cool - (b9a888b) - dcog989
- (**settings**) move the quote size slider below the sources - (022e34f) - dcog989
- (**settings**) keep both width and column sliders visible - (6e723b4) - dcog989
#### Refactoring
- (**background**) remove the NASA APOD image source - (e40b6a1) - dcog989
- (**settings**) sort dropdowns - (6c15621) - dcog989
- (**settings**) sort ambient effects alphabetically - (868b893) - dcog989
- (**settings**) drop the daily prefix from image type labels - (948ad8c) - dcog989
- (**settings**) move link sorting above the width slider - (5062b17) - dcog989
- (**settings**) reorder link settings and use radios for sorting - (9a883f2) - dcog989
#### Miscellaneous Chores
- updates - (182a8fc) - dcog989
#### Style
- (**dust**) desaturate palette colours and soften the glow - (3f538de) - dcog989
- (**rain**) tune the streak opacity, speed - (3f1b24a) - dcog989

- - -

## v0.13.0 - 2026-12-13
#### Features
- (**onboarding**) provide detailed example default settings with diorama profile - (4b120d1) - dcog989
#### Bug Fixes
- (**board**) allow dragging links in sorted views - (457fd84) - dcog989
- (**settings**) seed the zone field from an untracked settings read - (b5bbb39) - dcog989
#### Miscellaneous Chores
- update screenshots - (e3c5dfd) - dcog989

- - -

## v0.12.0 - 2026-12-13
#### Features
- (**background**) restore TIFF wallpapers - (4b08747) - dcog989
- (**clock**) add a 24-hour day/night analog face - (2813619) - dcog989
- (**clock**) add optional second clock for another timezone - (3c01494) - dcog989
- (**profiles**) delete a saved profile from the data tab - (b3942b9) - dcog989
#### Bug Fixes
- (**bg**) bundle the matrix font and enhance animation - (88a550b) - dcog989
#### Miscellaneous Chores
- updates, readme refined - (934fdc4) - dcog989
#### Style
- (**settings**) move fieldset hints into the info tooltips - (2ea78f3) - dcog989
- (**settings**) put the weather link on its label row above Size - (de654fd) - dcog989
- (**weather**) regroup and reorder the settings controls - (02a41e3) - dcog989

- - -

## v0.11.0 - 2026-12-12
#### Features
- (**background**) add dim, blur and greyscale image effects - (8741599) - dcog989
- (**bedtime**) add a scheduled warm, dimmed night mode - (449afbe) - dcog989
- (**import**) read bookmarks from HTML exports - (90633a7) - dcog989
- (**settings**) add an info hint to every section - (b68712b) - dcog989
- (**settings**) add an About tab - (8e98300) - dcog989
- (**weather**) add hourly forecast and air quality - (40ccef4) - dcog989
#### Bug Fixes
- (**widgets**) replace the widget scrim with a contrast-aware text shadow - (5ce001c) - dcog989
#### Refactoring
- (**background**) drop TIFF support and warn on unsupported images - (9cbbf70) - dcog989
#### Miscellaneous Chores
- updates - (75c6109) - dcog989
#### Style
- (**background**) slow the wallpaper crossfade to 1.5s - (ded7fd9) - dcog989
- (**settings**) pair short controls on one line - (5cd95c6) - dcog989

- - -

## v0.10.0 - 2026-12-11
#### Features
- (**profiles**) restore groups and links with a profile - (92e52ad) - dcog989
#### Bug Fixes
- (**board**) open the add forms in anchored dialogs - (7908a9d) - dcog989
- (**clock**) stop a click from holding the hover zoom - (155c76c) - dcog989
- (**permissions**) keep image service consent across provider switches - (f31adf1) - dcog989
- (**settings**) let the gear reveal on hover after a pointer close - (33b4469) - dcog989
#### Build system
- (**vite**) drop the LERC and Zstd TIFF decoders from the bundle - (81a248b) - dcog989
#### Refactoring
- (**css**) rename --font-small to --font-ui - (f529f45) - dcog989
#### Miscellaneous Chores
- update screenshots, app description - (d206500) - dcog989
#### Style
- (**background**) default the slideshow period to 20 minutes - (d185b89) - dcog989
- (**board**) size the icon-view add-link button like add-group - (7ec3bbd) - dcog989
- (**board**) give the add-link form a panel surface - (477d8d9) - dcog989
- (**settings**) space the icon size value from its unit - (785ed66) - dcog989

- - -

## v0.9.1 - 2026-12-11
#### Bug Fixes
- (**background**) decode local TIFF images with geotiff - (e120b5f) - dcog989
#### Documentation
- agents + readme.md refined, new screenshots - (dbc53c4) - dcog989

- - -

## v0.9.0 - 2026-12-11
#### Features
- (**profiles**) increase saved profiles to four - (d9397b9) - dcog989
- (**theme**) derive the palette from the UI colour - (8bcfdab) - dcog989
#### Bug Fixes
- (**clock**) anchor the date gap to the time baseline - (7d2d5cf) - dcog989
- (**permissions**) keep icon consent across profile switches - (ff29228) - dcog989
#### Style
- (**board**) double the gap between groups - (1a773ec) - dcog989

- - -

## v0.8.2 - 2026-12-11
#### Bug Fixes
- (**clock**) clear the neon flicker after the hour changes - (59196e1) - dcog989
- (**i18n**) correct icon revocation and restore wording - (8d07446) - dcog989
- (**layout**) stack the bottom chrome before the search can cover the quote - (a6b0415) - dcog989
- (**log**) clear startup entries and report removal failures - (23d5c0f) - dcog989
- (**manifest**) request optional file URL access for local links - (1a24586) - dcog989
- (**permissions**) release unused icon and weather access - (64635d6) - dcog989
- (**quotes**) drop contextless entries and stray hyphens - (4c9ddef) - dcog989
- (**quotes**) announce quote changes and expose clipped notes - (7756038) - dcog989
- (**quotes**) keep working corpora when one fails to load - (14cb8cc) - dcog989
- (**search**) respect reveal and cover the engine fallback - (29cdec6) - dcog989
- (**touch**) keep the icon edit button out of the link and enlarge small targets - (05a7adb) - dcog989
- (**weather**) time out requests and drop a rounded minus zero - (a91c0ae) - dcog989
- (**weather**) refresh a missing reading and tidy the poll path - (9a23b63) - dcog989
#### Refactoring
- (**quotes**) move repeated corpus notes into the loader - (a16f444) - dcog989
#### Miscellaneous Chores
- (**css**) remove unused file-picker styles and a duplicate rule - (a0a6d2c) - dcog989

- - -

## v0.8.1 - 2026-12-10
#### Bug Fixes
- (**background**) fall back to the theme colour when sampling fails - (c12a829) - dcog989
- (**background**) show a huge daily original from its thumbnail - (01cd5da) - dcog989
- (**background**) keep the daily poll alive through failures - (ab40e83) - dcog989
- (**backup**) keep merged link ids unique - (54175b9) - dcog989
- (**board**) harden drag, focus and keyboard handling - (66ac655) - dcog989
- (**board**) place a link after the lower half of a row - (33c70fa) - dcog989
- (**contrast**) use the theme's secondary target for widget text - (db49816) - dcog989
- (**icon**) give Google Contacts its own mark instead of the shared G - (7f6e5d7) - dcog989
- (**icons**) badge digit hosts and keep local hosts off the services - (d9f1bd3) - dcog989
- (**icons**) bound remote icon fetches and count every failure - (7a0081e) - dcog989
- (**icons**) stop the SVG comment check backtracking - (2cb76c6) - dcog989
- (**import**) keep Bonjourr folders inside their parent group - (e1fdaa6) - dcog989
- (**import**) show folders a ticked parent already imports as ticked - (c810cfb) - dcog989
- (**import**) release bookmark access once the folder tree is read - (519e812) - dcog989
- (**layout**) clear the saved-profile stack from the widget corner - (8a5bd90) - dcog989
- (**model**) accept a lone surrogate in a file path - (1e98b0a) - dcog989
- (**reset**) clear the stale notice and restore offer - (b9a86b4) - dcog989
- (**restore**) settle access and cleanup after a replace - (b32fb33) - dcog989
- (**restore**) ask for host and icon access from the restore dialog - (29d61bf) - dcog989
- (**scene**) place the sun by hour angle and tone widgets to the sheet - (9d5c04b) - dcog989
- (**session**) keep a newer board when a save fails - (3d1d96b) - dcog989
- (**settings**) keep image batches, links and async choices consistent - (0ffc003) - dcog989
- (**settings**) ask for restore access in one gesture - (bc1f0ec) - dcog989
- (**storage**) keep the write block until a reset erases the data - (c596e6f) - dcog989
- (**storage**) keep profile data through the late read and a replace restore - (b035867) - dcog989
- (**usage**) keep click counts when the board fails to load - (de1ca3b) - dcog989
- (**weather**) drop a negative wind speed from the cache - (a077d78) - dcog989
#### Tests
- (**import**) cover a duplicate URL inside one folder - (927c523) - dcog989
- (**sort**) guard stored order for links with equal usage - (30c3a48) - dcog989
#### Refactoring
- (**app**) drop the server-side hover guards - (45cb218) - dcog989
- (**canvas**) require the resize hook - (2c59a05) - dcog989
- (**icons**) drop the unused monogram host field - (c90fc0b) - dcog989
- (**model**) reuse clamp and drop unused helpers - (1b712ff) - dcog989

- - -

## v0.8.0 - 2026-12-10
#### Features
- (**effects**) vary the snowflake shapes - (809d074) - dcog989
#### Bug Fixes
- (**bg**) keep the matrix frame between draws - (08f0d30) - dcog989
- (**effects**) brighten the rain so it shows over wallpapers - (a1c2edb) - dcog989
- (**scene**) thin out the mainly clear sky - (078b12a) - dcog989
- (**settings**) show only saved profile buttons - (990a824) - dcog989
- (**storage**) retry a start-up read failure instead of reporting unreadable data - (6287ad1) - dcog989
#### Performance Improvements
- (**clock**) composite the sweep hand in CSS - (c14140d) - dcog989
#### Miscellaneous Chores
- updates - (9efa9e2) - dcog989

- - -

## v0.7.0 - 2026-12-09
#### Features
- (**background**) replace custom image URLs with daily image services - (202cb82) - dcog989
- (**clock**) add spoken-text clock face - (e981c3f) - dcog989
#### Bug Fixes
- (**clock**) anti-alias analog hands in Firefox - (c0362b8) - dcog989
- (**settings**) match profile buttons to the gear size - (777aa07) - dcog989
#### Performance Improvements
- (**background**) reuse the sampled widget colour - (8182aa9) - dcog989
- (**clock**) cap the sweeping hand at 60 fps - (b05cee9) - dcog989
- (**effects**) precompute the rain and snow tilts - (af00d9e) - dcog989
- (**icons**) parse each href once and skip unchanged prunes - (5e70741) - dcog989
- (**model**) reuse the title collator and plural rules - (46b5c68) - dcog989
- (**scene**) load rain and snow on demand - (8ca6d22) - dcog989
- (**settings**) build the panel and each tab on demand - (cd114f7) - dcog989
- (**startup**) paint the board from the first storage read - (d7832bd) - dcog989
- (**storage**) keep wallpaper samples parsed for the session - (dbe6f65) - dcog989
- (**weather**) poll on the interval instead of every new tab - (ec0d476) - dcog989
#### Tests
- (**clock**) stop adding a trailing space to midday and midnight - (58c2bfc) - dcog989
#### Refactoring
- (**settings**) sort image services alphabetically, prefix daily - (d32df1d) - dcog989
- address codebase review findings - (ab450f2) - dcog989
#### Style
- (**quote**) widen the quote panel - (7b8f38b) - dcog989
- shorten the content fade to 100 ms - (85b3a92) - dcog989

- - -

## v0.6.0 - 2026-12-09
#### Features
- (**icons**) derive monogram badges from the host - (e31c420) - dcog989
#### Bug Fixes
- (**backup**) confirm remote icon access in a dialog after import - (472b63a) - dcog989
- (**backup**) restore remote icons on import and persist the source as remote - (647d13c) - dcog989
- (**clock**) keep neon digits from shifting - (1469290) - dcog989
- (**scene**) widen the diorama cloud speed range - (bcd21bd) - dcog989
- (**startup**) paint the stored theme before load and use one short entry fade - (c5cc946) - dcog989
- (**widgets**) fade the widget block so late weather mounts stay visible - (32c5607) - dcog989
#### Revert
- remove the failed startup paint workaround - (4b6b9fd) - dcog989
#### Refactoring
- (**settings**) drive selects from their values - (27b3fc0) - dcog989
- (**ui**) consolidate shared base styles - (211996f) - dcog989
- remove unwanted date format - (80209e9) - dcog989
#### Miscellaneous Chores
- format - (af21075) - dcog989
- format - (e64a2df) - dcog989
- updates - (0d675e2) - dcog989

- - -

## v0.5.1 - 2026-12-08
#### Bug Fixes
- keep local wallpapers when switching profiles - (a15d5ea) - dcog989
- brighten group links on card hover - (c88f9d5) - dcog989

- - -

## v0.5.0 - 2026-12-08
#### Features
- (**backup**) include saved profiles in exports and restore them - (2eb81b5) - dcog989
- (**clock**) add numeric, long-name and day-of-year date formats - (4a424ee) - dcog989
- (**quotes**) widen verse panels to the longest line - (693a2a5) - dcog989
- (**settings**) merge link opacity into the Groups reveal option - (e1467dc) - dcog989
- (**weather**) add feels-like, UV, rain and gust details - (52989fd) - dcog989
#### Bug Fixes
- (**app**) keep permissions, restores and icon caches consistent - (fb8c29e) - dcog989
- (**settings**) size the settings dialog to the active tab's content - (943b3b6) - dcog989
- (**ui**) force the dark scheme and translate date labels - (005b16d) - dcog989
- (**validation**) accept SVG prologues and constrain stored ids - (af066b1) - dcog989
#### Documentation
- add AMO link - (003f4ad) - dcog989
- add the privacy policy - (a685212) - dcog989
#### Refactoring
- (**settings**) split panel into tab components - (fbee8ff) - dcog989
#### Miscellaneous Chores
- format - (16afc12) - dcog989
- add screenshot for AMO - (3cd9c44) - dcog989

- - -

## v0.4.0 - 2026-12-08
#### Features
- (**build**) generate the AMO source archive with the package - (182d660) - dcog989

- - -

## v0.3.0 - 2026-12-08
#### Features
- (**background**) add a large Jambo logo background - (8a2d67b) - dcog989
- (**profiles**) add three saved settings profiles with page shortcuts - (ef7826e) - dcog989
- (**settings**) split the panel into visuals, content and data tabs - (8f0df68) - dcog989
#### Bug Fixes
- (**app**) allow an empty board instead of forcing a first group - (d7e56a9) - dcog989
#### Build system
- write packages to dist/ instead of artifacts/ - (bd56b15) - dcog989
#### Miscellaneous Chores
- updates - (c753abb) - dcog989

- - -

## v0.2.1 - 2026-12-07
#### Bug Fixes
- (**build**) build Svelte fragments as a tree to clear the AMO innerHTML warning - (0874832) - dcog989
#### Documentation
- add screenshot to readme - (30fe96b) - dcog989
#### Build system
- (**release**) package the extension after bumping the version - (0d86260) - dcog989

- - -

## v0.2.0 - 2026-12-07
#### Features
- (**diorama**) draw conifer and broadleaf treeline with daytime colours - (d96d71b) - dcog989
- (**diorama**) paint the scene from traced cloud art and live weather - (f28488c) - dcog989
- (**weather**) show the sun's current and highest angle - (aea7566) - dcog989
#### Bug Fixes
- (**board**) match new group panel font size to the rest of the ui - (27a8a01) - dcog989
- (**diorama**) place the moon where it actually is - (b0bb8a9) - dcog989
- (**diorama**) draw stars as sparkles - (9f35479) - dcog989
- (**diorama**) keep the treeline inside the viewport on narrow windows - (c4c22be) - dcog989
- (**diorama**) make clouds opaque so they hide stars - (c515fa6) - dcog989

- - -

## v0.1.0 - 2026-12-07
#### Features
- (**background**) add a time-of-day diorama background - (260ba4d) - dcog989
- (**backup**) confirm imports in a dialog and keep remote icons - (1b6451b) - dcog989
- (**bg**) glow the matrix lead and enlarge the glyphs - (2b2e0df) - dcog989
- (**bg**) add rain and snow ambient effects - (cb77a51) - dcog989
- (**bg**) add a matrix code rain effect - (3051ee1) - dcog989
- (**bg**) add a spotlights ambient effect - (c2e6890) - dcog989
- (**bg**) make the particle field read as drifting dust motes - (f2017af) - dcog989
- (**categories**) rename reorder actions to move before/after - (38b53e9) - dcog989
- (**clock**) add Digital LED and Digital Neon faces - (9519c43) - dcog989
- (**clock**) add a Digital LED face - (4759848) - dcog989
- (**clock**) add face, time format, seconds mode and date format selectors - (4ee604c) - dcog989
- (**clock**) add long date format with full weekday and month - (830163e) - dcog989
- (**diorama**) add weather and a dev time/weather preview - (a5a2dd6) - dcog989
- (**diorama**) show the current weather in the scene - (160e027) - dcog989
- (**home**) set the homepage and new tab, with an Android fallback - (96fbf05) - dcog989
- (**icons**) size category cards to their icon block - (af117b1) - dcog989
- (**links**) paste a custom SVG icon from the link menu - (370ef88) - dcog989
- (**onboarding**) offer a ready-made default page alongside imports - (106dd45) - dcog989
- (**particles**) enlarge and diversify spots, speed up drift - (ae41b1b) - dcog989
- (**quotes**) add previous and next buttons - (22d0dd4) - dcog989
- (**quotes**) rebuild corpus from curated quotations - (37ae80b) - dcog989
- (**search**) add optional Firefox search bar - (ef7c316) - dcog989
- (**settings**) grow the panel out of the gear - (7409319) - dcog989
- (**settings**) use radio buttons for short option lists - (c128bd6) - dcog989
- (**settings**) apply image URLs on blur and add a clear images button - (16007bd) - dcog989
- (**settings**) add Visuals fieldset for accent colour and ambient effect - (11b284f) - dcog989
- (**settings**) split icon options into their own fieldset - (1f50eb0) - dcog989
- (**settings**) add an accent colour for links and controls - (8b367ac) - dcog989
- (**settings**) show the logo beside the panel title - (d239480) - dcog989
- (**settings**) make link sort order global - (054b7fe) - dcog989
- (**settings**) open local wallpapers from an Add images button - (4f1de1e) - dcog989
- (**settings**) pluralise Quotes and Effects, quote section first - (540193c) - dcog989
- (**settings**) single import button for backups and Bonjourr - (5da0415) - dcog989
- (**snow**) elliptical flakes with varied size, brightness and a faster fall - (03d65d7) - dcog989
- (**snow**) bigger faster flakes, denser fall and wind gusts - (22843f3) - dcog989
- (**theme**) derive the UI palette from one hue - (b5b7ade) - dcog989
- (**weather**) add a configurable click-through link - (cbb07cc) - dcog989
- (**weather**) add outlook, astronomy, wind options and adaptive polling - (2718f41) - dcog989
- (**weather**) follow the 12/24-hour setting for sunrise and sunset - (c97359a) - dcog989
- (**weather**) enable by location, add clear button and rename unit label - (82f77b5) - dcog989
- (**weather**) remove updated time - (96305f4) - dcog989
- expand quote groups to sourced public-domain corpora - (904abb0) - dcog989
- add weather icons and optional sun times - (f4fbf13) - dcog989
- include local wallpaper file names in backups - (11bdc29) - dcog989
#### Bug Fixes
- (**app**) restore the board when a save fails - (d62bc30) - dcog989
- (**app**) repair restore, first-run and board replacement paths - (33c8eb6) - dcog989
- (**app**) fade in the homepage instead of popping - (09f6721) - dcog989
- (**background**) sample the widgets' corner and keep the crossfade - (c11f2c9) - dcog989
- (**backup**) keep restore and export honest - (f5216db) - dcog989
- (**backup**) drop useless local wallpaper file names - (d60b34c) - dcog989
- (**bg**) lean rain streaks by their own fall speed - (314e359) - dcog989
- (**board**) open the link editor from a fading dots button - (800aa9a) - dcog989
- (**board**) move custom icons into the link edit dialog - (e374629) - dcog989
- (**board**) edit links in a dialog so icon groups keep their columns - (ff1a5be) - dcog989
- (**board**) return focus after an inline form closes - (348826b) - dcog989
- (**board**) keep link drags off sorted views and on the board - (b23611f) - dcog989
- (**board**) keep the dragged link id after the null check - (f0096a7) - dcog989
- (**board**) move a link down one place and lock drag under a sort - (8bbd501) - dcog989
- (**clock**) show the current time and reuse formatters - (29838a6) - dcog989
- (**clock**) use the accent colour for the seconds hand and pin - (ff00100) - dcog989
- (**diorama**) disable ambient effects while the diorama is shown - (e33d19d) - dcog989
- (**i18n**) choose plurals by the bundled message language - (62ed843) - dcog989
- (**i18n**) remove internal board term from user-facing copy - (b9ae0a3) - dcog989
- (**icons**) correct site origins and harden icon loading - (9e19980) - dcog989
- (**icons**) keep cached icons painted across reloads and updates - (6e6c3e3) - dcog989
- (**icons**) require host access as well as consent - (25b930f) - dcog989
- (**icons**) look for a favicon beside the page before the host root - (b08368a) - dcog989
- (**icons**) stop showing Google's 404 globe and use DuckDuckGo's mark - (f75b058) - dcog989
- (**import**) keep keyboard focus when the folder list changes - (61fe11f) - dcog989
- (**import**) handle Bonjourr folders, unusable folders and cap accounting - (3176127) - dcog989
- (**layout**) keep the quote left in the chrome row - (21104e7) - dcog989
- (**layout**) match the quote-to-widgets gap to the widget gap - (e2a8f78) - dcog989
- (**layout**) trim widget line boxes so text bottoms meet the page inset - (d1e07a2) - dcog989
- (**lint**) skip the quoted corpora in spell checking - (42be7c4) - dcog989
- (**log**) queue log reads and clears with writes - (de30280) - dcog989
- (**model**) correct local link parsing and duplicate settings - (82362df) - dcog989
- (**permissions**) release optional access when it is no longer used - (18116db) - dcog989
- (**quotes**) replace double hyphens and trim long verse - (8efb57f) - dcog989
- (**quotes**) repair malformed corpus text - (9b45dd9) - dcog989
- (**quotes**) drop the duplicated proverbs from the wisdom corpus - (b240878) - dcog989
- (**quotes**) keep the quote when the source set is unchanged - (1a5f9da) - dcog989
- (**run**) rebuild dist while web-ext watches it - (35ea3a6) - dcog989
- (**settings**) apply the panel review findings - (4b7a514) - dcog989
- (**settings**) confirm backup import before replacing the page - (a4edc81) - dcog989
- (**settings**) preview date formats with today's date - (4166777) - dcog989
- (**storage**) keep data we cannot read or do not own - (9a4236b) - dcog989
- (**ui**) raise contrast, focus visibility and touch targets - (ebe0030) - dcog989
- (**usage**) forget counts for links removed from the board - (753d63d) - dcog989
- (**weather**) keep the cached reading and hide polar sun times - (1c03977) - dcog989
- (**weather**) refresh when the location changes - (5bfc027) - dcog989
- (**weather**) open Open-Meteo's location page for the configured coordinates - (d42a866) - dcog989
- (**widgets**) scale the weather and clock gap with their size - (3c1591d) - dcog989
- (**widgets**) scale weather and clock from their docked corner - (7e898e1) - dcog989
- (**widgets**) align the clock and weather on their last text baseline - (b31a4d6) - dcog989
- ui text refined - (dcc6a0f) - dcog989
- gate releases and keep startup errors in the log - (e55eb44) - dcog989
- align quote and widgets with the page edge - (bbed902) - dcog989
- prevent onboarding content from widening the page - (04ada6b) - dcog989
- use native file inputs for backup import - (87ff378) - dcog989
#### Performance Improvements
- (**bg**) render particles at 30 fps from soft sprites - (2fc3745) - dcog989
#### Documentation
- readme refined, app description updated - (95b2c26) - dcog989
- updated for recent changes - (f05e99f) - dcog989
#### Tests
- (**bg**) cover rain and snow wrapping - (1811136) - dcog989
- (**weather**) cover the weather client - (96c15a0) - dcog989
#### Refactoring
- (**bg**) share one canvas loop across the ambient effects - (1e99bcf) - dcog989
- (**board**) inline the group menu handlers - (8bf5feb) - dcog989
- (**board**) extract the link drop index with a test - (ce2ea34) - dcog989
- (**board**) drop the unreachable untitled name fallback - (623ab59) - dcog989
- (**contrast**) share the widget scrim style - (5a1e20a) - dcog989
- (**effects**) rename the particles effect to dust fairies - (9e86991) - dcog989
- (**settings**) move visuals to top, links sorted under link format, neutral grey surfaces - (3874830) - dcog989
- (**settings**) make link format the group mode switch and simplify icons - (296f518) - dcog989
- (**settings**) merge vertical and horizontal alignment into one row - (fcbc693) - dcog989
- (**settings**) move background colour to visuals and rename background images fieldset, etc - (fc2f0d0) - dcog989
- (**settings**) replace columns with icon columns and group width - (daf65a0) - dcog989
- (**settings**) report the local image count beside its picker - (d3e93e4) - dcog989
- (**settings**) move the ambient effect into Background - (540ef57) - dcog989
- (**settings**) drop duplicate bookmark import - (ff08c8a) - dcog989
- (**storage**) accept only the current schema 1 shapes - (463df2e) - dcog989
- (**storage**) drop schema migrations and reset to v1 - (f2debba) - dcog989
- (**ui**) centralise base control and dialog styling - (0f0f4bf) - dcog989
- rename categories to groups - (6d0128d) - dcog989
#### Miscellaneous Chores
- (**deps**) bump taiki-e/install-action from 2.90.11 to 2.90.13 - (7151226) - dependabot[bot]
- (**deps**) bump actions/setup-go from 7.0.0 to 7.1.0 - (d1bf093) - dependabot[bot]
- (**i18n**) remove unused messages - (3c24dc9) - dcog989
- format - (d2804de) - dcog989
- delete redundant gitkeep - (b0599ae) - dcog989
- correct logo title - (c00d295) - dcog989
- new logo - (6365a7f) - dcog989
- rebrand display name to Jambo, update description - (e972339) - dcog989
- format - (4d79ceb) - dcog989
- git init - (2baa935) - dcog989
#### Style
- (**app**) sort the backup import - (4654af2) - dcog989

- - -

