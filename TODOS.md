# Breezyfin TODOs

Backlog for unfinished/planned work only, grouped by estimated implementation scale.

Rules:
- Scale describes expected implementation complexity and regression risk, not priority or release timing.
- Keep validation/test runbooks in `CHECKS.md` after their related implementation is complete.
- Move investigation items into a sized section once their constraints and likely implementation are understood.
- Keep deferred platform-compatibility work in its own section rather than assigning it an active implementation scale.
- When the section is empty after work has been completed, keep the section for future use.

## Small changes / issues

Expected scope: localized fixes and small UI or interaction changes with limited
regression risk.

- Remove the deprecated `jellyfinAuth` read-and-migrate path no earlier than `0.4.0`, after the managed `breezyfin_servers` migration has shipped for multiple release cycles.
  Before removal, document that users upgrading directly from older releases may need to sign in again and verify logout, switch-user, cache clearing, and multi-server restoration remain correct.

## Medium changes / issues

Expected scope: bounded work spanning a small number of services, scripts, tests, or UI surfaces.

- Move CI and both release workflows to a supported Node.js LTS version. Pin the
  webOS packaging CLI to a tested version. Keep the Enact runtime generation unchanged.
- Update vulnerable development dependencies independently of the Enact migration.
  Prioritize the local development server, process launchers and build-time parsers.
  Review pinned overrides and upstream constraints before changing the lockfile.

- Add a bundled, versioned announcement Popup for important release notices.
  - Store dismissed announcement IDs instead of storing only the last-seen version.
  - Show one notice at a time after authentication restores on a normal browsing panel.
  - Defer the notice while Login, Player, crash recovery, or another blocking Popup owns
    focus.
  - Reuse the shared popup surface, action button, first-focus, and `onHide` lifecycle.
  - Use a separate, non-dismissible migration flow for changes that invalidate credentials.
- Implement an update service that reuses the announcement system.
  The service should detect an available update and show changelog entries newer than the
  installed version.
- Add an opt-in, non-blocking `test:demo` integration smoke suite against the controlled
  Jellyfin/plugin development container.
  - Cover server discovery, authentication, bounded library paging, image delivery,
    PlaybackInfo contracts, and Breezyfin plugin capabilities.
  - Support passwordless and configured authentication.
  - Keep normal Jest and release CI gates independent of a live server.
  - Use an isolated test user, strict timeouts, token redaction, and explicit cleanup for
    unavoidable mutations.
  - The official Jellyfin demo server may provide optional read-only playback checks until
    the development container has suitable media. It must not become authoritative or
    blocking.

## Large / cross-cutting changes

Expected scope: architectural work, a new feature surface, or changes spanning services, settings, UI, persistence, and TV validation.

- Replace the agenda-only Calendar with a TV-native Calendar.
  - Keep Agenda as an alternate view.
  - Default Calendar to a Monday-first week.
  - Add Day, Week, and Month navigation.
  - Selecting a day in Month must open Week. Selecting a day in Week must open Day.
  - Query and cache only the active date range.
  - Share Movie and Episode filtering, provider warnings, and paging.
  - Use Breezyfin and Enact Spotlight primitives. Do not adopt an independent browser
    calendar focus model.
- Use the advisory `npm run audit:hotspots` file/function rankings and baseline growth to plan incremental decomposition of the largest current hotspots, especially `subtitleRenderer`, `App`, and Media Details focus/interaction hooks.
  Metric growth alone must not block otherwise correct work.
- Decompose `preparePlaybackNegotiation()` into ordered internal negotiation passes while
  preserving the current decorated PlaybackInfo response and pure `PlaybackPlan` boundary.
  - Separate request/source admission, selected-track resolution, subtitle delivery,
    dynamic-range safety, URL validation, required decisions, and diagnostics.
  - Keep request order, source-selection policy, consent precedence, fallback behavior,
    and the public `jellyfinService.getPlaybackInfo()` contract unchanged.
  - Add parity fixtures for Direct Play, Direct Stream, Transcode, client subtitles,
    server burn-in, explicit audio selection, and Dolby Vision/HDR decisions before
    moving each pass.
- Decompose `usePlayerRecoveryHandlers` by recovery family without creating separate
  recovery authorities.
  - Keep one recovery transaction manager, one recovery ledger, and one pure recovery
    policy boundary.
  - Move HLS, session-rebuild, subtitle, dynamic-range, and terminal action execution
    into focused internal executors that revalidate identity after asynchronous work.
  - Remove compatibility attempt refs only after ledger-backed characterization tests
    prove equivalent reset and carry behavior.
- Expand contextual settings help beyond the completed technical playback and subtitle controls.
  Cover remaining settings with the shared sibling help action and popup lifecycle.
- Define the next Breezyfin Lightweight ASS/SSA compatibility slice.
  Candidate gaps are advanced collision behavior, arbitrary text vector masks, mixed inline `\org` transforms, advanced vertical layout/collision behavior, and transform/vector edge cases; avoid pursuing full libass parity without representative files and real-TV performance evidence.
- Add bounded attachment-font delivery and lifecycle handling for client subtitle renderers.
  The Apothecary Diaries S01E12 LostYears sample requests Albino and Iwata Mincho Old Pro-Fate B. Lightweight
  does not register embedded fonts; the current libass/JASSUB adapters use bundled fallback
  fonts rather than the MKV attachments. Retain fallback when attachment delivery fails.
- Investigate remaining SVG drawing blur, shadow, and rasterization differences against
  libass. Use The Apothecary Diaries S01E12 particle effects at 00:00:16.50 and 00:00:46.70
  as local references. Shared override scanning now recognizes those drawings; full
  effect parity remains unverified.
- Reduce [time to the first visible drawing](docs/tv-responsiveness.md#bitmap-warm-up-and-recovery).
  Measure layer changes and main-thread delivery separately from bitmap transfer.
  Check both playback from the beginning and the first seek after Continue.
  Separate delayed worker replies from main-thread fallback and missed presentations.
  Capture the first burst after installation with a trace of consecutive tasks, garbage collection,
  lyric layout and presentation. Compare the trace with a fast reload.
  Target gaps below 250 ms and tasks below 150 ms on first playback and repeat seeks.
- Add VobSub/DVD subtitle delivery and client-rendering support if the Jellyfin raw subtitle endpoints and bitmap renderer libraries provide a reliable path.
  Keep unsupported image formats on the existing consent-gated burn-in/no-subtitle fallback
  flow.
- Expand staged panel loading reveal beyond Media Details (background -> branding -> full UI) with data-ready gating so reveal only starts after panel content is loaded.
- Set up a GitHub Pages demo backed by a safe, maintainable demo Jellyfin environment.
- Add advanced SyncPlay queue management after the core coordinator is validated on TV:
  queue editing/reordering, repeat, shuffle, and host-oriented queue controls.
- Consider adding a Seerr-backed `Plan to Watch` Watchlist feature only as a distinct request-planning surface; do not merge it with the native Jellyfin Likes Watchlist source.
- Add authenticated Seerr Request action to `ProviderItemPopup`.
  Keep compact Discovery feed loading paged and fetch bounded enriched details only when the popup opens; do not add one upstream detail request per Home card.

## Needs investigation before sizing

Expected scope: unknown until profiling, API research, dependency analysis, or real-device reproduction establishes the cause and constraints.

- Audit panel visual structure and interaction-style ownership before the next UI cleanup.
  - Inventory popup surfaces, action buttons, selected states, focus, hover, active,
    disabled, loading, empty, and error presentations across all panels.
  - Identify equivalent panel-local markup, CSS modules, mixins, and token overrides that
    can move to existing shared components or narrowly scoped new primitives.
  - Preserve panel layout ownership, Sandstone Spotlight behavior, Classic and Elegant
    semantics, Performance modes, and webOS compatibility files.
  - Consolidate one primitive family at a time with rendered and real-TV validation. Do
    not replace intentional panel-specific composition with one universal component.
- Investigate shorter audio replacements. Measure negotiation, source attachment,
  seek, first preview and first moving frame separately. Do not preload a second native surface without
  webOS evidence that the approach is safe.
- Profile the first Player control mount separately from the faster
  [repeat reveals](docs/tv-responsiveness.md).
- Reduce large Search page mount time beyond the smaller initial render window.
- Reduce the cost of mounting a visible second Settings section.
- Resolve occasional empty Library viewports immediately after wake.
  Keep [profile expansion](docs/browse-motion.md) to older engines and
  lower-memory TVs separate from the current defaults.
- Investigate whether supported webOS generations expose a decoder-level readiness or
  cooldown signal after native audio changes or source replacement. Compare DirectPlay,
  DirectStream, and native HLS across TV models and codecs. Do not reintroduce a fixed
  delay. Record detach-to-attach timing, early decoder errors, first audible output, and
  A/V alignment. Only reconsider `WA-009` after repeatable TV evidence identifies an
  affected runtime and supports an adaptive, scoped response.
- Investigate the HLS/native-HLS readiness contract across supported webOS generations.
  Compare native-HLS error, `canplay`, `playing`, and timeline evidence with HLS.js
  `MEDIA_ATTACHED`, `MANIFEST_PARSED`, and `FRAG_BUFFERED` during cold/warm startup and
  server subtitle burn-in. Use the diagnostics-gated first-fragment, buffered-seconds,
  engine-to-playing, timeline-progress, and early-stall measurements. Keep one
  current-generation buffered fragment as the readiness threshold unless repeated TV
  captures show that another bounded condition reduces early stalls without materially
  delaying startup. Do not collapse engine-ready and playback-start gates or remove
  generation checks until real-TV evidence establishes an equivalent contract.
- Investigate jagged large-glyph outlines in the Breezyfin Lightweight ASS renderer on webOS.
  - Preserve the synchronized effect and fill layers. They keep outlines out of the
    source-colored fill and preserve wrapping.
  - Compare authored font availability and fallback, webOS text rasterization,
    device-pixel scaling, and bounded shadow or stroke alternatives.
  - Accept a change only if it does not regress line wrapping, source colors, or TV
    performance.
- Evaluate Enact 5, Limestone, and React 19 only when Breezyfin can raise its minimum webOS requirement or maintain separate legacy and modern builds.
  Keep that framework migration separate from routine tooling security updates.
- Investigate server discovery for manual login, including SSDP/webOS constraints and fallback discovery approaches when multicast is unavailable through VPNs or segmented networks.
- Investigate a proper navbar/search scroll-under overlay using Enact-supported layout and virtual-list insets.
  Avoid negative-margin, transform, or duplicated-scroll workarounds.
- Investigate Jellyfin Plugin Pages support for the Breezyfin plugin.
  Confirm the supported server-version registration and authorization model, then decide which configuration/status pages belong in Jellyfin without coupling the TV client to
  injected scripts or making Plugin Pages a prerequisite for REST capabilities.
- Expand the Discovery metadata popup into a split detail layout.
  - Preserve title, year, genres, rating, director, and writer metadata.
  - Add an optional gallery of at most three images on the left.
  - Show focusable previous and next controls only when multiple images exist.
  - Let metadata use the full width when artwork is unavailable.
  - Allow season selection for series before the future authenticated Seerr Request action.

## Deferred compatibility work

Platform-specific cleanup intentionally reserved for the final compatibility phase, after the main application feature set and architecture are stable.

- Improve webOS 6 login/switch-user backdrop reliability in `src/views/LoginPanel.js` and `src/views/login-panel-styles/_login-panel-compat-webos6.less`.
- Fix webOS 6 badge spacing/sizing and missing badge visibility issues in Favorites and Search.
- Fix extra whitespace before the first Library option on webOS 6.
