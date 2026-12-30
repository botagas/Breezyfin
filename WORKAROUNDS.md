# Active Workarounds

This register documents intentional implementation constraints that can look redundant,
unusual, or safe to simplify but are required by the current webOS, Enact, Sandstone, or
third-party runtime. It is not a list of normal product fallbacks.

## Maintenance

- Add an entry when a change deliberately works around an upstream/runtime limitation.
- Link the concrete implementation and its automated or manual validation.
- State the removal condition. Do not remove or generalize a workaround until that
  condition is met and the listed checks pass on supported TV hardware.
- Update or remove the entry in the same change that alters the workaround.
- Keep ordinary playback recovery, image fallback, subtitle policy, and empty/error
  states in their owning architecture docs unless they depend on a specific upstream
  defect.

## WA-001: React 18 `react-is` build alias

**Status:** Active.

**Constraint:** Breezyfin runs React 18, but Enact CLI 7.3.2 and newer can resolve its
React 19 tool dependency's `react-is` during development builds. Sandstone then reports
valid React 18 children as invalid.

**Implementation:**

- `package.json` maps Enact's `react-is` alias to the explicitly pinned
  `react-is-18` package alias.
- `package-lock.json` locks that alias to React 18.3.1.
- `scripts/code-audit/find-runtime-dependency-drift.cjs` rejects generation drift.

**Removal condition:** Remove only when Breezyfin migrates the complete runtime to a
compatible Enact/React generation, or an Enact CLI release no longer leaks its tool
dependency into application element validation.

**Validation:** Run `npm run audit:runtime-deps`, `npm run lint`, and a development build.
The initial render must not emit invalid-child PropType warnings for valid Breezyfin
components.

## WA-002: Relative webOS package entry assets

**Status:** Active.

**Constraint:** webOS launches the packaged application through `file://`. Root-relative,
repository-prefixed, or HTTP entry assets can therefore produce a black screen even
though browser-hosted development works.

**Implementation:**

- `package.json` keeps `enact.publicUrl` set to `.` independently of `homepage`.
- `scripts/code-audit/find-metadata-drift.cjs` protects the package setting.
- `scripts/copy-subtitle-assets.cjs` validates generated JavaScript and stylesheet entry
  paths after packing.

**Removal condition:** Remove only if the supported webOS package launcher no longer uses
file-based application assets, or the build tool provides an equivalent package-safe
asset contract.

**Validation:** Run `npm run audit:metadata`, `npm run pack-p`, and `ares-package dist`.
Confirm `dist/index.html` uses relative `./...` entry paths and the IPK boots on TV or the
simulator.

## WA-003: Enact CLI embedded lint bypass

**Status:** Active; standalone lint remains mandatory.

**Constraint:** Enact CLI 7's embedded Webpack lint configuration enables React 19
compiler-only rules that are not valid for Breezyfin's React 18 runtime. Running that
embedded lint can therefore reject supported application code for the wrong framework
generation.

**Implementation:**

- `package.json` runs `enact pack` with the supported `--no-linting` option.
- CI and release workflows run `npm run lint` before either pack command.
- `eslint.config.js` is the checked-in React 18-aware lint authority.

This bypass applies only to Enact's embedded build lint. It must never be used to skip
the repository lint gate.

**Removal condition:** Remove when the Enact build tool uses a lint configuration
compatible with Breezyfin's selected React runtime, or after a coherent framework
migration makes the embedded rules applicable.

**Validation:** Run `npm run lint`, then both `npm run pack` and `CI=true npm run pack-p`.
CI must continue to fail on standalone lint errors before packing.

## WA-004: JASSUB static assets and forced Canvas2D backend

**Status:** Active and version-guarded for JASSUB 2.5.6.

**Constraint:** JASSUB's WebGL renderer is unreliable on supported webOS devices. Its
published static fallback imports also cause Enact/Webpack to generate circular worker
chunks, and its package does not include every runtime asset in the shape Breezyfin
needs.

**Implementation:**

- `scripts/prepare-subtitle-package-assets.cjs` prepares the fallback font and package
  sources before packing.
- `scripts/subtitle-assets/jassubCanvas2dPatch.cjs` forces Canvas2D and removes static
  bundler fallback imports with source-shape and version guards.
- `scripts/copy-subtitle-assets.cjs` copies and validates worker, WASM, font, and renderer
  assets.
- `src/views/player-panel/utils/subtitle-renderers/jassubRenderer.js` supplies explicit
  packaged asset URLs and reports the Canvas2D backend.

**Removal condition:** Re-evaluate on every JASSUB upgrade. Remove the backend patch only
after JASSUB WebGL renders reliably during sustained playback on all supported webOS
generations. Remove the static-entry patch only when upstream packaging no longer creates
worker/WASM fallback chunks in Enact builds.

**Validation:** Run the JASSUB patch tests, `CI=true npm run pack-p`, and
`ares-package dist`. Confirm no `chunk.jassub-worker.*` or `chunk.em-pthread.*` file is
generated and JASSUB reports `backend=canvas2d` while rendering on TV.

## WA-005: Sandstone internal focus-scale selectors

**Status:** Active and intentionally narrow.

**Constraint:** Sandstone does not expose a stable public switch for every internal
VirtualList/VirtualGridList focus-scale layer used by the current Enact 4/Sandstone 2
runtime. The scale and shadow materially increase repaint cost and can destabilize fixed
TV grid/list geometry.

**Implementation:**

- `src/components/MediaVirtualGrid.module.less` disables the internal scaled wrapper for
  shared uniform grids.
- `src/views/WatchlistPanel.module.less` applies the same bounded override to Watchlist
  insight lists.

Both selectors intentionally match Sandstone-generated class-name fragments. Do not
broaden them or copy them into panel styles.

**Removal condition:** Replace these selectors when the supported Sandstone version
offers a public non-scaling focus API, or after a framework upgrade provides equivalent
performance and geometry without the override.

**Validation:** Run `npm run audit:styles` and manually verify pointer/5-way focus,
non-scaling card geometry, scrolling, and repaint performance in all virtualized panels.

## WA-006: Watchlist mixed scroll ownership and static state viewport

**Status:** Active, panel-local workaround.

**Constraint:** Watchlist and populated Statistics use `AppScroller` so their content can
move beneath the shared navbar. Series Progress, Completed Series, and Movie History need
exclusive Sandstone `VirtualList` ownership for reliable virtualization and focus. An
empty/loading Statistics state has no scrollable content, and placing that state inside
`AppScroller` gives it different vertical geometry from the other advanced-tab states.

**Implementation:**

- `src/views/WatchlistPanel.js` selects one scroll owner per tab and uses
  `statisticsUsesStaticViewport` while Statistics has no populated result.
- `src/views/WatchlistPanel.module.less` gives Watchlist and advanced-tab state surfaces
  explicit bounded geometry.
- `src/components/IntegrationPanelLayout.js` remains the shared owner of the surrounding
  toolbar-safe layout.

Therefore, empty and loading Statistics states cannot use the populated view's
unconditional `scrollable` value.

**Removal condition:** Replace when the shared integration layout can render loading,
empty, and error states in one consistent viewport independent of whether `AppScroller`
or a Sandstone virtual list owns content scrolling, without regressing navbar scroll-under
behavior or Spotlight navigation.

**Validation:** Verify every Watchlist tab in loading, error, empty, and populated states;
confirm matching state placement, one vertical scroll owner, content-under-navbar
behavior where intended, and stable pointer/5-way focus.

## WA-007: Capability-scoped legacy webOS styles

**Status:** Active for supported legacy TVs.

**Constraint:** Older webOS browser engines have unreliable flex `gap`, implicit
aspect-ratio sizing, backdrop filtering, and scroll metrics. Base-theme behavior cannot
always degrade safely without explicit dimensions or alternate surfaces.

**Implementation:**

- `src/styles/compatMixins.less` contains shared capability fallbacks.
- `src/components/toolbar-styles/_toolbar-compat-webos6.less` owns the legacy toolbar
  path.
- `src/components/media-row-styles/_media-row-compat-webos6.less` stabilizes Home row
  geometry.
- `src/views/search-panel-styles/_search-panel-compat-webos22.less` and
  `src/views/favorites-panel-styles/_favorites-panel-compat-webos22.less` stabilize
  virtual-grid scroll metrics.
- Additional component/panel compatibility files are catalogued in `THEMES.md`.

**Removal condition:** Remove individual rules only after Breezyfin raises its minimum
webOS version beyond the affected engine or capability probes and real-TV tests prove the
base path reliable.

**Validation:** Run the style audits and the legacy checks in `CHECKS.md`, then verify
Classic/Elegant layout, popups, rows, and virtual grids on the affected TV generation.

## WA-008: Split native and HLS.js startup evidence

**Status:** Active for supported webOS media runtimes.

**Constraint:** Native webOS playback may not emit `canplay` until `video.play()` is
requested, while HLS.js must exclusively own its attached MediaSource and can buffer
while playback remains paused. Calling native `video.load()` after HLS.js attachment can
detach or reset that MediaSource. Cold Jellyfin subtitle burn-in can also take longer
than the normal post-`play()` progress deadline before producing its first segment.

**Implementation:**

- `src/views/player-panel/hooks/usePlayerSourcePipeline.js` owns native media reset,
  native source assignment, and the required `video.load()` calls. It resets native
  media before HLS.js attachment, does not call native lifecycle methods while HLS.js
  owns the attached MediaSource, and destroys HLS.js before resetting media during
  teardown or replacement.
- Native playback becomes engine-ready immediately and requests playback without waiting
  for `canplay`.
- HLS.js becomes engine-ready only after the first current-generation `FRAG_BUFFERED`
  event and uses a separate 30-second bootstrap deadline.
- `src/views/player-panel/hooks/usePlayerStartupCoordinator.js` starts the 12-second
  no-progress deadline only after `video.play()` is requested; its 15-second client
  subtitle deadline remains independent and is not restarted by readiness rerenders.
- Startup evidence is ignored until the current engine is ready and its `play()` request
  has been issued. Media events created before the active source attachment are rejected,
  and HLS.js media errors stay on its generation-bound callback path.
- Recovery callbacks use source-token identity before teardown.
- A recovery that intentionally tears down its source retains a separate transaction for
  the item, playback generation, and load request. The recovery may publish a replacement
  only while that transaction remains current.

**Removal condition:** Revisit only when all supported webOS generations provide a
consistent pre-play native readiness signal and the selected HLS.js integration can
prove that native media lifecycle calls after attachment no longer reset its
MediaSource. Keep separate engine and playback deadlines unless both adapters expose an
equivalent readiness contract. Track the remaining HLS readiness investigation in
`TODOS.md` before relaxing this workaround.

**Validation:** Run the source-pipeline/startup tests, then test cold and warm server ASS
burn-in in the Simulator and native DirectPlay/DirectStream/native-HLS on TV. Confirm
HLS.js waits for one buffered fragment, native playback does not wait for `canplay`, and
Back/replacement cannot leave stale HLS callbacks, recovery continuations, or background
audio active.

## WA-009: Native runtime audio changes require source replacement

**Status:** Active for supported webOS media runtimes.

**Constraint:** Native webOS exposes `AudioTrackList` membership and change events, but
no dependable event proving that a newly enabled decoder output is audible and aligned
with the current video frame. Pausing for a fixed delay can resume stale audio behind the
video and create persistent A/V desynchronization.

**Implementation:**

- `usePlayerAudioTransition` pauses on the current frame and keeps the active source attached
  during PlaybackInfo preparation. It then commits a generation-bound replacement source
  and restores the prior position and play/pause state.
- When a user accepts a different supported alternative during a track switch, the player
  starts a controlled replacement from the pre-prompt position and play state.
  If the supported track is already active, the player restores the play state in place.
  Runtime audio conversion uses the same transition. Initial decisions keep the restart path.
- If native matching fails, exclude DTS and TrueHD only when the remaining supported
  codecs and complete language sequence agree with the TV. Never apply this mapping
  to subtitles, saved preferences, or HLS playlists.
- The replacement uses DirectPlay, DirectStream, or Transcode negotiation for the requested
  audio track.
- For explicit multi-track DirectPlay, the startup coordinator selects the native
  track even if Jellyfin reports the selected index as its default. On webOS the
  container default can remain enabled instead. Recheck the enabled flags when
  playback starts and reapply the selection if the runtime reset them.
- If discovery or verification fails, retry once with DirectPlay disabled. The
  server URL must identify the requested audio stream. If the retry fails or needs
  new consent, restore the previous source during runtime switching.
- The paused progress snapshot is awaited before preparation. Successful readiness closes
  the captured old PlaySession; rollback closes the failed replacement before restoring the
  old paused session. Cancelled or decision-blocked preparations close only the session that
  normal Player teardown does not own.
- Video-surface mount waiting is awaitable and cancellable. It preserves the exact prepared
  transaction and cannot detach the old source or allocate a generation before the surface
  exists.
- `usePlayerStartupCoordinator` requires replacement metadata and position restoration
  before startup. A failed committed swap restores the previous source in a fresh paused
  generation; preparation failure leaves the original paused source attached.
- During initial DirectPlay startup, the startup coordinator can select an explicit native
  audio track through `AudioTrackList`. The coordinator allows 10 seconds for metadata
  and then 1.8 seconds for track discovery. A successful selection releases the audio
  gate immediately. The coordinator checks the list again at each deadline because
  a runtime may omit track events. These deadlines do not measure audible readiness.
- The coordinator selects native audio before restoring the position. It allows
  five seconds on direct files and fifteen seconds on HLS for a requested seek
  to emit `seeked` with `seeking` false and
  the position within 0.35 seconds of the target. A matching timestamp alone
  does not confirm that the decoder completed a seek.
- For a nonzero native audio resume, the coordinator requires at least 0.25 seconds
  of forward playback before it confirms startup. Paused replacements stay paused.
  Defer verification until Play. A seek before Play cancels the old target.
  On webOS, both `seeked` and `playing` can report the target before an earlier
  keyframe appears. Keep local DirectPlay output covered and muted during verification.
  For SDR, a sample at least four seconds behind the target followed by at least
  0.1 seconds of advancement still four seconds behind triggers the existing
  recovery path early. Four seconds is a position difference, not a timer.
  Do not apply early recovery to SyncPlay followers, HDR/DV, or ordinary user seeks.
  On an SDR native audio stall, the player can retry with DirectPlay disabled
  without forcing a video encode. Jellyfin determines whether it can copy video.
- If the client cannot select the native audio track during initial DirectPlay startup, it
  can use the server remux/transcode fallback. If selection fails before the
  initial seek, retain the intended resume position instead of the decoder's zero.
  During audio replacement, allow the full eligible native HLS fallback interval.
  Start the HLS.js metadata wait after the first buffered fragment.
- HLS.js remains in-place only when the current instance emits the matching
  `AUDIO_TRACK_SWITCHED` event. Timeout or stale events enter the controlled replacement.
- SyncPlay obtains the replacement position from its server-clock target and returns to
  authoritative Ready/Unpause handling rather than starting locally.

**Removal condition:** Permit native in-place runtime changes only if every supported
webOS generation provides a tested event or promise proving the selected decoder output
is audible and synchronized, not merely present in `AudioTrackList`. Track the decoder
lifecycle investigation in `TODOS.md` before replacing this workaround with a cooldown
or readiness-based path.

**Validation:** During native DirectPlay/DirectStream/native HLS, switch repeatedly while
playing and paused. Confirm the paused source stays attached behind the loading
surface during PlaybackInfo preparation. Check preview and artwork fallback separately.
Confirm all controls except Back remain locked. Verify the transition restores position and
the prior pause state.

Verify HLS.js commits only after the matching event. Verify SyncPlay waits for server
authority. Delay the video mount and confirm that it commits once. Press Back and confirm
that no delayed attachment occurs. Each superseded or failed Jellyfin PlaySession must
receive at most one stop report.

## WA-010: Bundled Enact CLI audit classification

**Status:** Active for pinned Enact CLI 7.3.3.

**Constraint:** The CLI tarball contains undeclared nested development tools. npm can
record those packages as extraneous without inheriting the CLI's development-only
classification. A later advisory can then fail the production audit for tooling
that is not in the application dependency graph.

**Implementation:**

- Regenerate the lockfile through npm to prune redundant extraneous tooling records.
  Correct development-only metadata is also valid; package versions must not be
  changed merely to reclassify their scope.
- `scripts/package-audit/runtimePackageGraph.cjs` checks the CLI's development-only
  declaration and rejects unclassified extraneous entries beneath its package path.
- `audit:runtime-deps` runs that check before evaluating production runtime versions.
- Regression tests keep a real production dependency in the runtime graph while
  rejecting the bundled-tool metadata that caused the Zod audit failure.

**Removal condition:** Remove only when the selected CLI's package no longer exposes
this metadata problem and clean installs plus both security audit scopes confirm
correct classification. Keep application security findings blocking.

**Validation:** Run the package-graph tests, `npm ci`, `npm run audit:runtime-deps`,
`npm audit --omit=dev --audit-level=high`, lint, workspace tests and release builds.
Review remaining unscoped build-tool advisories separately using `QUALITY.md`.

### WA-008 timing configuration

On webOS, native HLS can emit `playing` before the presentation clock advances.
Keep the visual cover independent of fallback evidence. Compare `first-playing`,
`first-advance` and `visual-ready` in startup diagnostics. Remove the extra visual
check only if supported TVs consistently present moving video at engine confirmation.

The native-HLS fallback window is snapshotted during playback preparation. Settings
provides 5, 10, 15, 20, and 30 seconds, with a ten-second default. Only sources already
eligible for HLS.js fallback receive this window. The pipeline arms fallback before
notifying the startup coordinator. The coordinator uses the larger of twelve seconds
and the selected window for that source's post-play watchdog. HLS.js bootstrap and
subtitle deadlines remain independent. Explicit native errors do not wait for the timer.

## WA-011: libbitsub PGS parsing after disposal

**Status:** Active for pinned libbitsub 1.10.1.

**Constraint:** libbitsub queues main-thread PGS parsing through `requestIdleCallback`
or `setTimeout`. Disposal clears `pgsParser` without canceling the queued callback.
Leaving Player during subtitle initialization can therefore cause a global `null.load`
error. Exceptions thrown by the scheduled parser also escape the original load promise.

**Implementation:** `scripts/subtitle-assets/libbitsubLifecyclePatch.cjs` adds disposal
checks at PGS loading boundaries, captures parser identity, and routes scheduled parsing
errors through promise rejection. Disposed loads must not publish loaded/error callbacks.
`scripts/prepare-subtitle-package-assets.cjs` applies the patch before builds. Exact
version and PGS-source hashes validate pristine and already-patched installations.
`scripts/copy-subtitle-assets.cjs` rejects renderer chunks that retain the unsafe parser
dereference. The patch does not enable VobSub or alter video/audio negotiation.

**Removal condition:** Upgrade only after an upstream release handles PGS disposal
across deferred parsing and worker completion. Verify the teardown regression on TV,
then remove the version pin and packaging patch together. Preserve cancellation tests.

**Validation:** Run the lifecycle patch tests before and after asset preparation.
Repeat preparation to verify idempotency. Build and inspect development and production
packages from a clean install. On TV, return to Details while PGS subtitles are loading,
including when declining an audio switch. No global error or late loaded notification
may occur. Normal bitmap subtitles must still render.

## WA-012: Sandstone Popup interrupted transition

**Constraint:** Sandstone 2.9.13 pauses Spotlight while a popup opens. If the panel
unmounts before the transition completes, the popup can leave its pause token held.
On webOS 25, opening the Details subtitle picker and invoking Play 30 ms later
reproduced the orphaned pause. The player received keys but focus did not move.

**Implementation:** `src/components/BreezyPopup.js` isolates access to Sandstone's
class instance. On ref detachment it resumes the instance's own Pause token and
removes that instance's key listener. Never call global Spotlight resume or
simulate an onHide callback during unmount. Normal dismissal still belongs to Sandstone.

Performance+ disables CSS transitions. A mounted media filter popup cannot
rely on a transition-end event in that mode. `MediaFilterControls` uses
Sandstone's `noAnimation` option so the normal hide handler can restore
the trigger and apply a pending selection. This is separate from cleanup
on unmount.

**Removal condition:** Remove the adapter when the installed Sandstone version
cleans up interrupted transitions. Recheck the class ref contract on upgrades.

**Validation:** Run the BreezyPopup regression tests and the rapid Details-to-Player
navigation check in `CHECKS.md`. Another pause owner must remain paused.
In Performance+, verify Back and Done in media filters with no transition event.

## WA-013: Standalone Lightweight drawing worker

**Status:** Active.

**Constraint:** The Enact iLib plugin can inject a reference to an undefined
`__webpack_require__.ilib_cache_id` into a worker entry.

**Implementation:** `scripts/copy-subtitle-assets.cjs` uses the Enact toolchain
to build `breezyfin-drawing-worker.js` as a standalone web worker asset.

**Removal condition:** Use the standard worker entry when the Enact build
can load it without page-only runtime dependencies on supported TVs.

**Validation:** Inspect the packaged worker and verify a worker-rendered frame
on the TV. A working main-thread fallback does not verify worker startup.

## WA-014: Sandstone Back release after panel navigation

**Constraint:** App handles Back on keydown. Sandstone Panels can issue a
second cancellation on keyup after the destination panel has mounted.

**Implementation:** `src/App/hooks/useAppBackKeys.js` consumes the matching
release only if App handled the press. Blur clears pending keys.

**Removal condition:** Remove release handling when a single input owner
routes both phases without duplicate navigation.

**Validation:** Open a movie on an appended Library page. Press and release
Back. Focus must remain on that movie. Repeat with an open popup.

## WA-015: Overlapping Library key presses

**Status:** Active for the [optimized Library profile](HELPERS.md#getlibrarygridprofile).

**Constraint:** Sandstone 2.9.13 can receive several separate Down presses
on the same focused grid item before the next row mounts. Each event then
requests the same row. This differs from intentional held-key filtering.

**Implementation:** [Grid destination tracking](HELPERS.md#usegriddestination)
uses the native stride and one pending destination. The grid requests focus
through `cbScrollTo` without a second animation. An instant scroll to an
unmounted card can move all current cards outside the viewport. The grid
defers that request by one animation frame. The grid must not simulate
key repeats or select a card before focus arrives. Sandstone stops an
accepted movement in its grid handler. An unhandled direction that bubbles
out of the grid must not block OK. On pointer takeover,
Sandstone can still hold an index for an unmounted row. The hook uses the
pointer card to replace that index and restores the current scroll position.

Enact places `floor(overhang / 2)` extra rows before the visible rows.
At exact row boundaries, a one-row overhang does not preload the preceding
row. The [layered profile](docs/browse-motion.md) uses two extra rows in
Library only. With one spare row, the hook asks Enact to center rapid
landscape jumps below the first row. The preceding row can then intersect
the viewport. Enact clamps the offset on small viewports. Reversals can
still outrun recycling. Keep the unmounted-card guard.

**Removal condition:** Remove the hook when the native grid reaches the
requested destinations without trailing input on all enabled profiles.
Recheck `stickTo` and `disallowNegativeOffset` on Enact upgrades. Remove the
alignment override if the compact window retains both neighbors without it.

**Validation:** Compare [separate presses and held input](docs/browse-motion.md)
on TV. Check stale selection, boundaries, pointer takeover and cancellation
after a query change or panel exit.

## WA-016: Object URLs in the standalone Lightning Lab

**Status:** Experiment only. The Enact application does not use this workaround.

**Constraint:** Lightning Renderer 3.14.0 resolves `blob:` image URLs as relative
package files under `file:`. Successful image requests and browser decodes do
not prove that the renderer received the image.

**Implementation:** The [lab platform](scripts/benchmarks/lightning/platform.mjs)
passes unknown object URLs directly to the renderer fetch and bitmap decoder.
The [combined shell](docs/lightning-shell.md#bitmap-handoff) can supply a
matching prepared bitmap or the original image blob for a pool-owned URL.
The [artwork experiment](docs/lightning-shell.md#artwork-turnover) can use
a private `bf-art:` key instead. The adapter must reject an expired key.
It must not pass the key to a network or package loader. The standard
platform handles all other sources. Keep the adapter local to the lab.

**Removal condition:** Remove the adapter when the unmodified platform handles
packaged object URLs and the lab no longer uses direct handoff or private
keys, or when the experiment ends.

**Validation:** Run the [artwork tests](scripts/benchmarks/lightning/artwork.test.mjs).
Use the [live TV procedure](docs/lightning-lab.md) to check texture acknowledgements
and visible artwork after card recycling. An HTTP development server alone
cannot reproduce the package URL resolution.

## WA-017: Space measurement in Lightning labels

**Status:** Experiment only. The Enact application does not use this workaround.

**Constraint:** The Lightning Renderer 3.14.0 canvas text path can measure
consecutive spaces as one space but paint the full string. The resulting
texture can clip the end of a track name.

**Implementation:** The [shell text adapter](scripts/benchmarks/lightning/movie-text.mjs)
collapses repeated ASCII spaces before layout and painting of plain labels.
The adapter does not change rich text, server metadata or subtitle files.

**Removal condition:** Remove the normalization when the renderer measures
and paints the same space advances, or when the experiment ends.

**Validation:** Run the [text tests](scripts/benchmarks/lightning/movie-text.test.mjs)
and the [browser track check](docs/lightning-panels.md#browser-checks).
Compare the painted width and allocated texture width.
