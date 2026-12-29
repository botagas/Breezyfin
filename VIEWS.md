# Views Guide

This guide covers top-level panels and panel-local modules in `src/views/`.

Player subtitle presentation separates authored ASS stage layout from managed captions.
`src/views/player-panel/hooks/useSubtitleCueFit.js` owns the managed measurement lifecycle.
`src/views/player-panel/components/SubtitleDrawingBatch.js` owns the optional
Canvas 2D surface, path cache, and SVG recovery for the current Lightweight document.
It clears expired drawings and releases the surface on replacement or unmount.
The renderer derives the diagnostic cue count from the native timeline sample.
The overlay decorates text and mixed cues. An isolated numeric drawing frame
passes raw events to the Canvas layout effect instead of building React cue
props per particle. React still owns the surface, placement, and SVG fallback.
The document-scoped drawing queue can submit isolated frames to a Canvas 2D
worker. The main thread may present a recent bitmap while the newest sample
waits. A seek, layer change, resize, or clear invalidates outstanding work.
During initialization or after worker failure, the same surface uses the
synchronous Canvas painter. A 600 ms frame timeout permits one replacement
worker per mounted subtitle document after 500 ms without drawings. A second
timeout or a non-timeout failure keeps the local painter. A document change
must remount the batch. A seek must not reset the retry budget.
`useSubtitleAnimation` can add one intermediate overlay sample for active animation.
Control-only renders reuse the cue groups, stage geometry, and drawing batch.
`SubtitleRunLine` passes the runs and numeric sizing inputs to memoized
`RunLayers`. Cue movement and fades can reuse the same spans and scoped rules.
New karaoke runs or changed sizing inputs must refresh the line.
The overlay remains presentational; parsing, markup normalization, and coordinate
derivation remain in Player-local utilities. Authored cues retain the styled-layer
offset opt-in and do not inherit ordinary caption safe-area insets.
Normalization protects matching multi-layer ASS lyric text composites from controls
avoidance as a unit. Ordinary inline colors, outlines, and shadows remain descendants
of the moved dialogue cue.

## Structure

- Keep each major panel in `src/views/<PanelName>.js`.
- Keep panel-specific decomposition in `src/views/<panel-name>/` using:
  - `components/` for presentational sections
  - `hooks/` for orchestrated behavior and side effects
  - `utils/` for pure panel-local helpers
- Keep styling in `src/views/*-panel-styles/` split files:
  - `_...-base.less`
  - `_...-elegant.less` (theme-specific)
  - `_...-shared-tail.less` (final overrides/perf)
  - compat files where needed

## Current panel-local decompositions

- `src/views/HomeSectionPanel.js` expands Home rows into paged section-result grids using
  shared panel scroll/cache behavior. Panel-local paging normalization and bounded
  filtered collection live in `src/views/home-section-panel/utils/`. HSS My Requests
  descriptors retain their HSS Home preview but use the plugin's complete ownership
  paging endpoint in View More.
- `src/views/HomePanel.js` treats enabled HSS descriptors as authoritative. Ordinary
  descriptors load Jellyfin items; Discovery descriptors load the named provider feed,
  preserve HSS ordering/layout, and use the shared linked/external activation path.
- `src/views/WatchlistPanel.js` provides the native Likes Watchlist plus plugin-backed
  Series Progress, Completed Series, Movie History, and Statistics views. Discovery
  feeds render only as enabled server-provided HSS Home sections. Its advanced result
  tabs give Sandstone `VirtualList` exclusive vertical-scroll ownership, use fixed
  scaled item metrics, and suppress the generic list focus zoom for full-width rows.
  Main insight rows open their embedded Jellyfin item while nested actions stop
  propagation. Each advanced tab has an independent 60-second cache; stale content
  remains visible during refresh and remaining first pages warm sequentially after the
  first successful advanced request. Watchlist and Statistics retain `AppScroller`.
  Per-tab cache and warming behavior lives in `src/views/watchlist-panel/`.
- `src/views/CalendarPanel.js` groups capability-gated Movie/Episode events by the
  client-local date and opts into provider-partial results while surfacing warnings.
  Filter replacement clears old-query results before loading the new query. Event cards
  preserve real episode numbering and prefer authenticated Arr artwork with linked
  Jellyfin Movie/Series artwork as fallback. Its media-type filter and Watchlist's view
  selector reuse the Settings-style `PanelTabNavigation`. The active Calendar
  implementation remains a single paged Agenda request; independent/staged date-range
  loading belongs to the planned Day/Week/Month architecture rather than a temporary
  Discovery-style feed loader.
- `src/views/SyncPlayPanel.js` browses, creates, resumes, suspends, and leaves native
  Jellyfin groups. App-level coordination owns queue/navigation state while Player owns
  timing against the currently attached video.
- `src/views/WatchPartyPanel.js` browses, creates, and password-joins authenticated rooms before playback.
- `src/views/library-panel/` (`hooks/`, `utils/`)
  - The [Library grid profile](HELPERS.md#getlibrarygridprofile) selects
    static surfaces, poster reveal, [vertical destinations](HELPERS.md#usegriddestination)
    and the image window. The filter popup suspends destination tracking.
    A page append must not replace the results container.
  - [Image layers](HELPERS.md#uselibraryimagelayers) stop during initial
    loading, a filter popup, panel inactivity, window blur or a hidden
    document. The card owns loading, WebP fallback and reveal. The browser
    decodes the mounted images without a second queue.
- `src/views/favorites-panel/` (`components/`)
- `src/views/login-panel/` (`components/`, `hooks/`, `utils/`)
  - Expired saved accounts open the credential step with the saved username and password
    focus. Connected credential steps may start Quick Connect when the server advertises
    support. Login owns layered Back navigation and cancels Quick Connect before leaving
    its waiting step.
- `src/views/player-panel/`
- `src/views/media-details/` owns the current Media Details page, presentational
  `sections/`, data loading, request caching, and delegated navigation.
  `src/views/media-details/MediaDetailsPage.js` provides the panel entry point.
  The Play or Continue label uses fresh item progress. On reactivation, non-series
  pages refresh progress without resetting track selections. Player Back waits for
  the stop report within the existing 1.4-second navigation limit.
- `src/views/media-details-panel/` retains shared pickers, the toast wrapper, track and
  credit hooks, and pure metadata helpers used by the current page.
- `src/views/settings-panel/` (`components/`, `hooks/`, `constants.js`, `labels.js`, panel-local formatting helpers)

## Conventions

- Prefer shared hooks from `src/hooks/` before adding panel-local hooks.
- Use `usePanelToolbarActions` for toolbar + layered back flow.
- Use `usePanelScrollState` for panel scroll restore/cache.
- Keep section snap/focus orchestration in panel-local hooks when a panel has multi-section directional navigation behavior.
- Keep callbacks event-driven with `data-*` payloads. Use direct DOM queries only when
  focus orchestration requires them.
- Prefer shared badge primitives from `src/styles/cardStyles.less` for watched/favorite/count overlays across panels.
- Keep comments minimal and only for non-obvious constraints.
- Keep provider failure states retryable and separate from authoritative empty results;
  never replace Calendar failures with unfiltered data or infer server visibility mode.
- In-flight provider and group requests must use a panel or session generation guard.
  Stale completions must not repopulate inactive panels.

## Related docs

- [`README.md`](./README.md)
- [`DEVELOPING.md`](./DEVELOPING.md)
- [`COMPONENTS.md`](./COMPONENTS.md)
- [`CHECKS.md`](./CHECKS.md)

## Technical Settings Help

`SettingsScroller` owns tab selection and section scheduling. The scroller must
measure the completed tab. Keep popups outside the tab update path.

Settings technical controls use sibling help actions rather than nested buttons.
`SettingsHelpRow` owns directional transfer between the primary control and help.
`SettingsPopupFrame` owns the Settings popup surface and first focus.
`SettingsOptionPickerPopup` shares selected-option presentation for bitrate and subtitle
renderer pickers. Numeric, confirmation, and log popups retain their existing composition.

Media Details passes available trickplay metadata only for the selected item or episode.
PlayerMediaSurface keeps the backdrop behind the loading indicator during blocking
audio changes. While a matching trickplay sheet loads, the player shows the
themed loading surface without artwork. Missing or failed previews use the
normal artwork. The crop follows the transition target, not the decoder clock.
The player must not wait for a preview. An explicit start can load missing
metadata without refreshing the resume position. Keep one sheet hidden between
transitions. Reuse it for nearby targets on the same source. Track changes
must not repeat a completed lookup for that source.

Player skip prompts share one effective visibility policy. Loading, incomplete startup,
errors, playback decisions, inactive panels, and audio transitions suppress the prompt
without clearing segment dismissal state. Suppression cancels pending skip-focus work
and must not reveal or focus transport controls beneath a blocking surface.

## Responsiveness boundaries

- In `src/views/home-panel/`, `useHomeContent.js` owns the session snapshot,
  request generation, feed selection, revalidation and cache writes.
  `useServerHomeRows.js` loads server rows on visibility and handles retries.
  `useHomeEpisodeProgress.js` batches episode counts by series.
  [Home toolbar motion](HELPERS.md#usehometoolbarmotion) reduces live glass
  effects only during scrolling. HomePanel owns the render window, focus
  restoration and scroll anchoring.
- Home reuses session-scoped content on toolbar return and Back. Select Home while
  already there to force refresh. Built-in rows fetch only enabled feeds and hero
  dependencies. Only a visible row or eligible hero can end initial loading
  before My Requests and Watchlist finish.
  Mount at least the first two built-in rows and the rows through the saved focus
  target. Stage later rows after paint. A saved positive scroll offset or an
  unknown focus target requires the complete layout on mount.
  Cache only completed successful generations. Preserve the focused row on late insert.
- Favorites mounts card actions on first focus or pointer entry. Keep the actions
  available when focus moves into the buttons. Recycled cards must use the current item ID.
- `src/views/search-panel/` owns request cancellation and pagination. Search keeps the committed grid mounted during replacement. Block activation and
  pagination while pending. Back restores the last committed page, not pending text.
  Search mounts the visible rows first. Focus, scrolling or restoration enables
  one extra row in all modes. Other grids keep their mode defaults.
  `SearchResultCard` receives the individual item instead of the full page so that
  unchanged cards can skip presentation and artwork work during a new request.
  A failed first page shows a search error. A failed append preserves the committed
  items and offset. Focus or scroll near the end can retry the same page.
- Player isolates unchanged controls and track popups from timeline updates.
  Audio and subtitles share a single popup. Reset the list when its kind changes.
  Hold the visual progress slider and time labels while the menu covers them.
  Apply current time on dismissal. Do not pause the media clock, reporting,
  subtitle rendering or segment checks.
  Hidden controls must not receive focus or pointer input. Item replacement,
  errors and loading release the retained tree except during locked transitions.
  At 20 options including Off, Sandstone VirtualList owns scrolling. Option positions
  map to source track indices. The debug snapshot refreshes once per second; media
  events, progress reporting and playback deadlines keep their original cadence.
