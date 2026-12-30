# Views Guide

This guide covers top-level panels and panel-local modules in `src/views/`.

Player subtitle presentation separates authored ASS stage layout from managed captions.
`src/views/player-panel/hooks/useSubtitleCueFit.js` owns the managed measurement lifecycle.
`SubtitleDrawingBatch` owns the Canvas surface and SVG fallback.
[Lightweight helpers](HELPERS.md#lightweight-subtitle-layout) prepare drawing
frames outside PlayerPanel. Use the local painter during worker startup or
failure. After a 600 ms timeout, allow one replacement worker after 500 ms
without drawings. Only a new document resets the retry budget. Invalidate
pending frames on seek, resize, layer change or clear. Reuse lyric spans
during motion and fades. Refresh them when karaoke runs or sizing change.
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
  HomePanel stages rows through the saved focus target and preserves focus on
  late inserts. [Home hooks](HELPERS.md#home-panel-hooks) in `src/views/home-panel/`
  cache successful requests for the current session. Back reuses fresh content.
  Selecting Home while already there forces a refresh.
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
  - The [Library profile](HELPERS.md#getlibrarygridprofile) controls rendering
    and navigation. Suspend destination tracking and image hints during filtering.
    Keep the results container across appends. Cards own loading and fallback.
    Let the browser decode mounted images without a second queue.
- `src/views/favorites-panel/` mounts actions on first focus or pointer entry.
  Keep actions available while a button has focus. Recycled cards must use the current item ID.
- `src/views/search-panel/` keeps the last results during a new [request](HELPERS.md#usesearchpages).
  Block selection and pagination until completion. Back restores committed results.
  An initial failure shows an error. A failed append keeps the items and retry offset.
- `src/views/login-panel/` (`components/`, `hooks/`, `utils/`)
  - Expired saved accounts open the credential step with the saved username and password
    focus. Connected credential steps may start Quick Connect when the server advertises
    support. Login owns layered Back navigation and cancels Quick Connect before leaving
    its waiting step.
- `src/views/player-panel/` shares a track popup across audio and subtitles.
  Reset the list when its kind changes. At 20 options including Off, use Sandstone
  VirtualList and map list positions to source indices. Only the covered progress
  display may pause. Keep playback, reporting, subtitles and segment checks active.
  Hidden controls must not receive focus or pointer input.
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

## Settings integrations

`SettingsIntegrations` displays the local helper status and saved permissions.
Use the active account to grant consent. Inactive accounts can switch through
the existing Settings handler after saved-session validation. An expired
session offers Sign in again through the login panel. Users can revoke an
inactive grant without activation.
The shared Settings disclosure map owns Back. The permission dialog uses
`SettingsPopupFrame` with immediate focus on Cancel and restores the trigger
after closing. Automatic switching defaults to Off. The same popup confirms pairing
and unpairing independently of the profile grants.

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

## ProfileLinkPanel

`src/views/ProfileLinkPanel.js` uses a full-screen Sandstone popup during v2 and v3
linking. The existing Home launch notice owns presentation. The panel registers
its Back handler with the request, preserves selection during review and lets
the user stop remaining approvals. Profile validation stays in the service.

ProfileLinkPanel supplies content inside the shared Home launch surface.
Each step owns its controls. A direction key can restore focus from an
underlying panel without activating that panel. Back still follows step order.
