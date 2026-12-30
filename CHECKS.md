# Breezyfin checks

Use this runbook for implemented behavior. Keep unfinished work in [TODOS.md](./TODOS.md).
See [QUALITY.md](./QUALITY.md) for audit scope, triage and diagnostic rules.

## Core recurring checks

Before merging or publishing, run these commands from the repository root.
Run `npm ci` first on clean checkouts and after dependency changes.

```sh
npm run lint
npm run test -- --watch=false --runInBand
npm run audit
npm audit --omit=dev --audit-level=high
npm run pack
```

Run the focused checks for the affected features. Record the revision, device,
webOS version, results, and skipped checks. For UI changes, use pointer and
5-way input, both themes, and the affected performance modes.

## Release-oriented checks

1. Run the core checks on a clean install. Review the full `npm audit` separately.
   Confirm that the runtime, notice and hygiene audits passed. Do not waive a
   production failure because a second copy of a package is development-only.
2. Build the candidate with the intended channel. For stable, run
   `REACT_APP_ENABLE_PERSISTENT_LOGS=1 REACT_APP_RELEASE_CHANNEL=stable CI=true npm run pack-p`.
   For develop, substitute `REACT_APP_RELEASE_CHANNEL=develop`. Package each
   build before rebuilding into the same directory.
3. Run `npm run report:package-size`. Check relative entry URLs in `dist/index.html`,
   the app ID and version, `LICENSE` and `THIRD_PARTY_NOTICES.txt`. Look for
   unintended source maps, declarations, sensitive paths, and development assets.
4. Run `ares-package dist` with the webOS CLI. Inspect the IPK, not only the build
   directory. Keep stable and develop packages separate.
5. On webOS 22 (webOS 7) or newer, check sign-in, browsing, playback, Back,
   and resume. Test the changed features below. Record unavailable hardware and
   integrations as unverified. Treat webOS 6 as experimental. A Simulator result
   does not establish physical TV compatibility.

## Focused regression checks

### Diagnostics and performance

- Repeat the [TV responsiveness baseline](docs/tv-responsiveness.md). Compare the same
  profile, dashboard, tracks and input intervals. Record diagnostics and inspector state.
- Open Details from the first and last Home rows. Check Back focus and scroll
  restoration. Reopen Details from the overview with a 2 px saved offset. Verify
  playback-first focus. Enter a long cast row, then return to the saved section.
- Enter a Favorites card by pointer and 5-way. Check both actions, move away and
  return. Recycle the card and verify the current title and action targets.
- Fail the preferred image format and alternate URLs. Check the loading hint,
  final placeholder and successful image reveal after grid reuse.
- In Library, move seven rows down and back with 5-way input and the pointer wheel.
  Check resting, focused and hovered landscape cards in both themes and all
  performance modes. Verify the focus border, placeholder, status badges and
  progress bar. No overlay may escape the image. Verify portrait cards retain
  their rounded images.
  Verify that the next page loads near the boundary and that requests stop after a
  short final page. Change the library during a request. Check focus, image loading
  and empty rows on fast reversals in all modes. In both themes, verify that the
  landscape focus border changes immediately and remains distinct from adjacent
  cards. Repeat pagination in other shared grids.
- Return to Home through the toolbar, Back and explicit refresh. Disable and re-enable
  rows inside the cache lifetime. Delay My Requests and verify focus stays in view.
  Disable Recently Added and return only episodes for the hero. An empty Home
  message must wait for pending optional rows when no other content is visible.
- Change Search terms and filters during pagination. Pending results must not open.
  Navigate beyond the initial rows and return to the first result in Normal mode.
  Verify clear, Back, restoration, network errors and a late response after cancellation.
  Fail a page request. Verify the first page shows an error, not zero matches.
  A failed append must retain the grid and retry the same offset on navigation.
- Switch rapidly between Playback, Diagnostics and Subtitles in Settings. Check
  the first visible control, help navigation, final scroll bounds and the last
  row of each tab. Leave Settings while a second section is pending.
  Use the wheel and DOWN separately to reveal the next section. Verify that
  an inactive tab cannot trigger a late reveal on the current tab.
- Compare first and repeat Library passes through the append threshold. Record
  the reversal delay, request offsets and card identities. Open a newly appended
  card and check Back restoration. Repeat Search with large and small results.
  Compare the Details Back button with a complete remote Back press. The
  restored card must retain focus after key release.
  Repeat with a popup open. One press must close only the popup. At Home,
  verify that an unhandled Back still reaches the platform.
  A fast append must not flash a spinner. Delay a page response and confirm that
  the spinner appears, then clears on completion, query change or panel exit.
  Record the active [Library grid profile](HELPERS.md#getlibrarygridprofile).
  Compare Library image requests with mounted URLs. Reverse direction, switch
  queries, open filters and exit while artwork loads. Verify wheel and remote
  navigation, fallback images and no stale artwork or speculative requests.
- On a single row of three results, focus the middle card and press Down,
  then OK. The focused card must open without waiting for a timeout.
  With an incomplete last row, move down from a missing column. If focus
  moves diagonally, reverse with separate Up presses. Each full row must
  keep the column of the last card.
- Follow the [Library comparison](docs/browse-motion.md#library-window-comparison).
  Use the same TestUser query, theme, backdrop profile and performance mode.
  Record webOS, Chromium and the browser's memory bucket if available.
  Test 16 separate presses, one held key,
  reversals and movement across a page append. Compare actual focus with the
  expected card. Record image readiness and motion after release separately.
  During rapid round trips, distinguish an empty viewport from a visible
  card with pending artwork. Reverse direction before the next frame and
  confirm that the previous destination does not take focus.
  The inspector must not count a screensaver wake key as a movement.
  Press OK during delayed focus. The old card must not open. With the remote
  cursor visible, point to a different column before scrolling stops.
  Confirm focus stays on that card. An inspector mouse event with a hidden
  cursor does not verify physical takeover. Test filters, Back and restoration.
  In both themes and all modes, check all four poster corners before and
  after focus, pointer hover, loading and slot reuse. The focus border,
  progress and status badges must stay inside the artwork.
  Static Library surfaces must not switch filters during movement.
  On Home, check that Elegant glass returns after scrolling stops. Classic
  and Performance+ must not start a motion timer.
- Compare Up and Down targets at keydown before and after the Library window
  change. Record immediate, next-interval and final focus separately. Check
  100 and 160 ms reversals, page append, and memory after 30 seconds idle.
  Follow the [matched runs](docs/browse-motion.md#library-window-comparison) for the
  compact and balanced windows. Repeat after reopening Library. Compare
  callback gaps during input and after release separately from focus latency.
  On a separate geometry pass, check image bounds, completion, current source
  and opacity. An instant poster must keep the loading hint until load or
  fallback. A recycled card must not reveal the previous item.
  Check all columns. The focused card must fit inside the viewport after
  the turn and return. A loaded neighbor must not hide a missing target.
  Verify the layered window on eligible TVs. Lower or missing memory
  values must not increase the mode's overhang or enable the hint.
  Inspect computed `will-change` on images and card shells. Verify that
  the image hint stops during filters, panel exit and runtime suspension.
  Check system screensaver blur separately from app suspension. The TV can
  remove focus while the document remains visible.
  Repeat after wake. Keep geometry probes out of the timing runs.
- In Library, Favorites and Home View More, open media filters in each mode.
  With 5-way input, Back must restore focus to the trigger without applying
  a draft. Done must apply a changed selection once. In Performance+, check
  both actions without a CSS transition. Verify navigation after dismissal.
- Test 19 and 20 options including Off. Open a large Player list paused and playing.
  Navigate beyond the viewport and back with pointer and 5-way. Check long labels,
  selection, Off, Back and reopening. Verify both themes and all performance modes.
- Alternate audio-first and subtitle-first runs while playing and paused.
  Check rapid Back and reopening, immediate DOWN, focus return and the first row
  after switching kinds. The Player track popup must skip transitions only in
  Performance and Performance+. Verify that the covered progress display catches
  up on close while playback and subtitle timing continue.
- Hide and reveal Player controls repeatedly. Verify hidden controls do not take
  focus or taps. Check the timeline, Play/Pause action and subtitle clearance
  after each reveal, a seek and an episode change.
  While paused, hide controls with Back. Reveal with UP and DOWN separately.
  Verify Play receives focus when no other action owns focus. A pointer reveal
  must not force directional focus.

- Start with Diagnostics off. Confirm optional logs, overlays and subtitle sampling
  stay off. Enable Diagnostics, reproduce playback, and inspect Logs for redaction.
  Turn Diagnostics off again. Recovery and subtitle fallback must still work.
- Compare performance on the same device, item and settings with Diagnostics off.
  Record explicitly when the measurement requires an overlay.
- Verify idle screensaver activation during browsing, suppression during playback,
  and dismissal with the remote without activating the underlying control.

### Browse performance checks

- Run `node --test scripts/benchmarks/measure.test.mjs scripts/benchmarks/library/clipping.test.mjs`.
  The checks cover the inspector input driver and the compiled poster styles.
  Use the [TV procedure](docs/browse-motion.md#procedure) to check actual navigation.

### Standalone renderer experiments

- When changing the lab, run `node --test scripts/benchmarks/*.test.mjs scripts/benchmarks/*/*.test.mjs`.
  Build the [separate lab package](docs/rendering-candidates.md#build-and-test).
  Check that the normal app has no lab assets or framework dependencies.
- Follow the [live TV procedure](docs/lightning-lab.md) with TestUser. Check
  Quick Connect cancellation, paging, focus, artwork, Back, suspension and sign-out.
  Run the [matched routes](docs/renderer-comparison.md) in Breezyfin and the
  Lightning, DOM and WebGL2 lab builds. Check the viewport, CSS canvas bounds
  and drawing buffer. Run [input bursts](docs/lightning-lab.md#input-bursts) separately.
  Record actual input spacing and the final index. Keep interrupted or
  incorrect routes separate from successful timing samples.
  Report [callback FPS](docs/renderer-comparison.md#interpret-the-measurements)
  and frame gaps together. Keep the results separate from displayed video FPS.
- For the [Lightning Home lab](docs/lightning-home.md), verify the five
  sections, Continue Watching order and active artwork. Test More, the
  preview and Back with keys and the pointer. Reverse during a heading
  adjustment. Compare adaptive, live and static glass on the same route.
  Verify that the idle shader returns after movement. Sign out of the lab.
- For the [combined Lightning shell](docs/lightning-shell.md), run the offline
  smoke test and repeat with the legacy API switch. Check the first ten Down
  presses after a fresh start. The grid must show the focused poster at
  index 30 after the second page arrives. Reverse to index 0. Open Details,
  visit Cast and return. Check focus, artwork, cancellation and sign-out.
  Verify the signed-in defaults: adaptive lens, one-row Movies preload and
  84 entries. Check the [bitmap handoff](docs/lightning-shell.md#bitmap-handoff)
  before and after recycling. Compare an empty pool with handoff on and off.
  Verify the waiting limits and sign-out cleanup. Record the first authenticated
  load separately. Run the same route at both cache limits. Cross 36 rows and
  reverse. Check eviction, poster readiness, focus and memory pressure.
  Report first visits and repeats separately. Test the physical remote
  and inspect glass over bright art.
  On idle Home, use the [Movies controls](docs/lightning-shell.md#movies-update-controls)
  to compare all three changes off and on. Reverse the order. Include a
  delayed response after a reversal. Check the scroll target and poster
  identity. A poster completion must not rebuild the grid with slot updates
  enabled. Layout entries must stay at or below 192 and clear on sign-out.
  Compare synchronous dispatch, first observed focus, poster readiness and
  callback gaps separately.
- For [artwork turnover](docs/lightning-shell.md#artwork-turnover), run the
  shell smoke test with `--artwork`. Compare the three card interiors before
  and after a reversal. Test stale keys, decode and canvas failures, route
  exit, hidden grids and sign-out. On TV, compare the same 96 rows in both
  directions. Separate the first visit from warm repeats and detailed traces.
  Record frame gaps, late posters, reloads, upload volume and memory. Check
  pointer takeover and poster position with the remote before changing defaults.
- For [label retention](docs/lightning-shell.md#bounded-label-retention),
  run the [36-row and 96-row replay](docs/lightning-shell.md#replay-label-retention).
  Compare both orders with the same warm pages. Cross the 84-image limit
  and the 4 MiB label budget. Check that the retained count never exceeds
  192. Test a failed cleanup, context loss, Back, suspension and sign-out.
  No label protection may survive exit. Record cold misses separately.
  In Chrome, add `--pressure` to the retention replay to check release
  and recovery with oversized posters. Exclude that pass from timings.
- Run the [expanded panel checks](docs/lightning-panels.md#browser-checks)
  with normal and masked APIs. Verify empty and unavailable feeds,
  cancellation, nested Back, settings reset and the muted synthetic clip.
  Keep the comparison drivers and test media outside both app packages.
- For WebGL2, check wide and tall crops, a scaled image and an exact-size
  image. Recycle a slot during decode. Force context loss and recovery in
  a test browser. Only current posters may return. Verify that sign-out
  clears the live session and that no stale artwork appears on the next run.

### Settings help and pickers

- Open technical setting help with pointer and 5-way input in Classic and Elegant.
  Verify the question-mark action remains circular rather than expanding into a wide
  text button, including while focused or hovered.
  Verify RIGHT enters help, LEFT returns, and UP/DOWN moves to the adjacent setting row.
  Verify ENTER on the setting retains its existing action and clicking help does not
  change the setting. Disabled settings must retain an actionable help button.
- Open and close help through Close and Back. Verify the first action receives focus,
  content remains visible through hide, and focus returns only to an active origin.
  Leave Settings during hide and verify focus is not restored into the old panel.
- Verify bitrate and ASS/bitmap renderer pickers retain their options, selected marker,
  initial focus, and persistence. Repeat in normal, Performance, and Performance+ modes.

### Track selection and native audio

- Expose one unlabeled Korean track for two Korean source tracks. Check that the
  player does not guess. Repeat with distinguishing channel metadata.
- Give English and Korean tracks the same title. Expose a partial runtime list
  and verify that the title cannot override the selected language. Repeat with
  equal track counts and a conflicting language at the selected position.
- Resume at a saved position and suppress metadata or track discovery. Verify
  that the stop report and the replacement stream retain the saved position.
- Switch audio with each native HLS timeout. Delay metadata until fallback and
  delay the first HLS.js fragment. Check for premature rollback and stale timers.

- On TV, use an MKV with a selected non-default Korean audio track. Confirm a Jellyfin
  `kor` stream maps to the native `ko` track, including when another language has a
  different track count. Verify the audible language, enabled native track, and unchanged
  Direct Play path when starting from Details and switching from Player.
- Test a Japanese-default MKV where Jellyfin returns the requested Korean index
  as `DefaultAudioStreamIndex`. Start with subtitles Off. Check that only Korean
  is enabled, then switch to English and back while playing and paused.
- Delay DirectPlay metadata beyond 1.8 seconds. Verify immediate selection when
  tracks appear. Check `initial-native-selection` for `metadataMs`, `firstTrackMs`,
  and native and source counts. Without metadata or tracks, expect
  `native-metadata-timeout` at 10 seconds. With metadata but no matching track,
  expect `native-track-discovery-timeout` 1.8 seconds after metadata. Check that
  Back and source replacement cancel both waits.
- Start a multi-track MKV with non-default AC3 from zero and from a saved position.
  Switch to another AC3 track while playing and paused. Verify the audible track,
  position, A/V sync, subtitle selection, and forward progress. A requested seek
  must finish before playback. Test Back during the seek and during recovery.
- Use `TestUser` for TV playback and Jellyfin diagnostic connections. Resume a
  movie twice in one session, moving the saved position both forward and backward.
  Check Continue from Details and Search, episode resume, and explicit restart at zero.
- Delay movement after `playing` on DirectPlay, native HLS and HLS.js. Verify
  continuous coverage until 250 ms of media progress. A seek must not count.
  Check Back, error, source replacement and stall recovery during the delay.
  Switch audio while playing and paused with both themes and performance modes.
  Verify a single cropped preview when available and artwork on missing or failed
  tiles. Paused switches must not play audio or reveal a blank frame.
  Repeat after DirectPlay falls back to native HLS and after HLS.js replacement.
  Verify silence until visual readiness and preservation of intentional mute on
  reveal, Back, failure and retry. Confirm a matching preview survives recovery
  and does not appear on another item or version.
  Delay the first sheet request. Check that artwork does not flash before the
  preview. Move across thumbnail and sheet boundaries in both directions.
  Start at an explicit position without cached Trickplay metadata. Check that
  playback starts independently of the metadata response. Switch audio twice
  within one sheet. Verify one lookup, sheet reuse and an updated crop.
  Check missing metadata, a late response after version replacement and
  UUIDs with different casing or hyphenation. No old preview may appear.
  Verify dimming, crop edges and the Performance+ no-blur fallback.
- For a nonzero native DirectPlay audio resume, verify that `playing` alone does
  not reveal video, audio, subtitles, skip prompts or progress. Check the original
  mute state after confirmation, Back and replacement. A frozen clock must still
  reach the startup timeout.
- Test an SDR seek target of 1366.846 s with samples of 1347.007 and 1347.208 s.
  Expect one early `native-position-rollback` recovery with diagnostics on or off.
  Compare the picture and sound with a short rollback that recovers normally.
  Verify no early retry for paused replacements, SyncPlay, HDR/DV or manual seeks.
  After a paused native audio switch, press Play at the restored position. Check
  that an SDR rollback stays covered and silent and retries at the switch target.
  Repeat with a seek before Play. Verify that playback uses the new position.
  Check `IsVideoDirect` and `IsAudioDirect` in the matching Jellyfin session.
  Requested codecs and the Transcode label alone do not prove re-encoding.
- Verify a saved subtitle selection restores across episodes with equivalent codes.
  Check HLS selection, distinct script and region tags, duplicate tracks, and
  subtitles Off. Record whether the original 28-track file from #43 was available.
- Set the preferred audio language to English, then explicitly select an unsupported
  Japanese track with a supported Japanese alternative present. Verify the compatibility
  prompt proposes Japanese and still requires confirmation. Repeat without a compatible
  Japanese alternative and verify the saved English preference is used when available.
- Select unsupported audio with a compatible alternative. Check both choices and
  Back with pointer and 5-way input. For audio conversion, confirm the requested
  index, video copy, and unchanged HDR/DV. Disable transcoding or remove server
  support and verify that the conversion action is absent.
- With the suggested alternative already active, accept while playing and paused.
  Verify the source generation, session, subtitles, and play state do not change.
  Check the audio-only rejection reason when the server does not confirm video copy.
- Select Off after text and bitmap subtitles. Verify no reload or position reset.
  Repeat with burned-in subtitles and verify a replacement. Press Back before
  replacement metadata arrives. Check the saved position and Continue label.
- Accept a supported alternative or audio conversion during playback and while paused. Check the
  original play state, position, subtitles, and audible language. Verify that
  the preference changes only after the replacement is ready. Compare the
  requested, negotiated, and applied audio indices in Diagnostics.

### Audio recovery and cancellation

- Resume DirectPlay with a selected native track on both sides of a long keyframe
  gap. With diagnostics enabled, compare the `native-timeline` target, confirmed
  seek, playing samples, first update, largest backward jump, buffered ranges and
  frame delta. A clock rollback before startup must not move the stop report or
  retry away from the requested position. Verify zero and SyncPlay positions.
  After startup, stall recovery must use the current position. Check that Back
  and source replacement discard pending observations.
- Simulate `playing` without progress on an SDR native audio resume. Check the
  stall diagnostic before teardown. Verify the first eligible server retry keeps
  the audio index and position without forcing video transcoding. Check video
  copy in the server logs. Verify HDR/DV consent and rollback on a failed switch.
- Simulate missing native tracks and a reset at startup. Verify at most one server
  retry, position and pause-state restoration, rollback on failure, and Back during
  negotiation. Check that a stale source cannot save a preference.
- After a native audio timeout and successful server fallback, select an unsupported
  track in the same movie and accept **Use supported track**. Force a second native
  timeout. Verify one new server request for the alternative, the correct language,
  position and subtitle selection, or a recoverable error. The player must not stay
  on **Preparing selected audio**. With subtitles Off, verify that the closing
  audio prompt does not flash a subtitle burn-in question. Repeat with Back
  during discovery.
- After initial native-audio fallback has been used, select Retry for the same item. Verify
  the fallback is available once again and remains limited across automatic replacement
  generations.
- Delay the paused progress report for more than five seconds. Verify the persistent
  switching status appears immediately, negotiation continues after the deadline, and Back
  cancels the wait without a later transition.
- Fail an audio replacement, then press Back while restoration is pending. Verify the
  cancelled restoration does not publish a fatal playback error.
- Supersede an audio replacement with playback recovery. Verify the stale replacement
  does not restore an older source or stop the active recovery session.

### Resume, HLS and playback recovery

- On a 20-track MKV with 12 native tracks, verify the full language sequence after
  excluding DTS and TrueHD. Accept Japanese FLAC while playing and paused. Check
  DirectPlay, the audible language, the restored position, and subtitles Off.
- Delay the HLS seek beyond five seconds. Verify success before fifteen seconds
  and rollback on timeout. DirectPlay keeps the five-second seek deadline.
- Stall DirectPlay after startup with server recovery disabled or exhausted.
  Expect one Retry/Back error. Delay recovery and verify no concurrent retries
  and no late error after Back, source replacement, or resumed progress.
- Stall native SDR HLS after playback starts. Verify HLS.js resumes at the stall
  position. Exhaust network recovery and check Retry and Back. Repeat with HDR/DV
  and verify no engine switch. Check pause, seek, buffer growth and replacement.
- Inspect the last 150 runtime records with Diagnostics enabled. Check engine,
  video codec request, buffer growth, frame delta and recovery action. Disable
  Diagnostics and verify the history clears.

- Play an episode past the server resume threshold, then press Back.
  Check Jellyfin for one stop at the current position and no trailing stop at zero.
  Reopen and verify resume. Repeat with Next Episode and autoplay. Confirm that
  cleanup does not report a stop for the new episode before playback starts.
  Check separate session stops during audio switching by PlaySessionId.
- Select each native-HLS timeout (5, 10, 15, 20, and 30 seconds). Verify an existing
  playback attempt retains its timing and the next attempt uses the saved value.
  Reset storage or provide an invalid value and verify the ten-second default.
- Delay eligible SDR native-HLS startup beyond twelve seconds with a longer timeout.
  Verify the startup watchdog does not preempt fallback. Verify immediate native errors
  still recover without waiting and HLS.js retains its independent bootstrap deadline.
  Verify HDR/DV sources do not acquire an otherwise-ineligible HLS.js fallback.
- Cancel or replace playback before fallback. Verify old timers cannot attach a source.
  Verify DirectPlay and non-HLS DirectStream retain their original startup deadlines.
- With the default timeout, delay native startup but supply evidence before ten seconds.
  Verify the native engine stays attached.
- Force a server-side transcode startup failure and verify the Player reports
  `Server transcoding failed` rather than generic format support. With Diagnostics
  enabled, verify the runtime trail includes the exit-code 159/systemd syscall-policy
  guidance; DirectPlay failures and failures after playback starts must retain their
  existing classifications.
- On an eligible DirectPlay startup failure outside native audio recovery, verify
  one transcode retry and preservation of HDR/DV and subtitle consent.
- Enter a skippable segment while playback is preparing, loading, recovering, or showing
  a playback decision. Verify prompts stay hidden and cannot capture focus, shortcuts,
  or Back. Resume playback and verify only currently eligible, non-dismissed prompts
  appear. Repeat around an outro, a seek, an audio replacement, and an item replacement.

### Subtitles and controls

- Start managed lightweight captions and let a subtitle gap pass. Verify the first
  cue after each gap fits inside its stage, including explicit per-run sizes. Resize or
  complete font loading and verify scaling does not accumulate. Replace the source or
  leave Player during a pending measurement and verify no stale work runs.
- Compare authored ASS margin placement with libass on both themes and performance
  modes. Check asymmetric margins, all alignments, multiline text, overlapping layers,
  letterboxing, and controls visibility. Theme caption insets must not add to ASS margins.
  Repeat with whole-layer offsets enabled. Preserve authored clipped signs and drawings.
- Reveal and hide Player controls with pointer and 5-way input during unpositioned ASS
  top and bottom dialogue. Verify the dialogue clears the corresponding controls and
  returns to its original position when controls hide. Repeat with stacked cues, whole-layer offsets,
  letterboxed video, both themes, and performance modes. Positioned signs, clipped text,
  drawings, transformed runs, and timed lyrics must not move. Verify rapid toggles,
  source replacement, and leaving Player cancel pending measurements.
- Toggle controls during multi-layer lyric text with an animated colored glow and a
  plain foreground. Verify the foreground does not move away from the coloring. Use the
  local reference (The Apothecary Diaries S01E12, `00:47`) for top and bottom
  lyrics. Repeat after seeking and
  track replacement, with both themes and performance modes. Ordinary dialogue with
  inline colors, outlines, and shadows must still move as a complete cue.
- Render SRT/VTT and structured events with nested italics, colors, escaped formatting,
  line breaks, and ASS alignment overrides. Verify tags do not appear as caption text.
  Raw ASS must retain literal HTML-looking text. Check scripts and event attributes cannot run.
- Compare comment-prefixed ASS drawings and consecutive transforms with libass at fixed
  timestamps. Include independent properties, overlapping same-property animations,
  nested parameter parentheses, animation boundaries, and repeated seeks. Verify override
  comments and drawing coordinates do not become visible captions. Retain literal braces
  in non-ASS captions. Measure dense-frame rendering on TV before claiming performance parity.
- Compare the [dense drawing benchmark](docs/tv-responsiveness.md) with subtitles Off
  and ASS on the same transport. Check SVG reuse across moves and neighbor expiry,
  layer order, clip boundaries, fades, resize, controls, seek and track replacement.
  Record maximum frame gaps and long tasks separately from node retention.
  At fixed media time, controls and diagnostic renders must not repaint the same
  drawing batch. Count changes must not schedule a second paint. Resize and seek
  must still update the surface.
  For dense Lightweight cues, compare the canvas `data-drawing-count` plus remaining
  SVG drawings with the reference count. Check that drawings clear between bursts.
  Verify that the surface survives cue gaps but not track replacement. Check fallback
  when the 2D context is unavailable. Compare rotation, opacity, layer order, offsets,
  and thin edges against SVG in both themes and all performance modes.
  Compare numeric scale, rotation, and opacity against the full style evaluator
  at transform boundaries, overlapping intervals, and after backwards seeks.
  Include mixed PlayRes batches and a long cue that overlaps expired short cues.
  Compare native time updates with Canvas paints separately from frame-gap runs.
  Verify that active animation can add one intermediate sample per coarse tick.
  Static cues, pause, buffering, and suspension must not drive additional updates.
  Check seek offsets, rate changes, track replacement, and resume after a seek.
  Check rotated paths with unequal axis scales and baseline offsets. Compare
  adjacent fills and opacity changes across frames. During lyric fades, verify
  that outline and content remain aligned after karaoke updates and stage resize.
  Compare isolated drawing matrices and opacity with decorated cues on forward
  and reverse seeks. Verify that mixed positioned content preserves paint order.
  Force context loss and check the current SVG rotation before replacing the track.
  Compare the lyric spans at 16.75 s with the inline reference. Check font size,
  outline, shadow, opacity, and geometry. Check that movement and fades retain
  the same run elements. Verify unscaled borders after a resolution change.
  On the drawing canvas, inspect
  `data-drawing-backend` during both bursts. Verify worker and main-thread
  rendering, a blocked worker, rapid seeks, suspension, resize and track replacement.
  Check that stale frames do not reappear after clearing or switching subtitles Off.
  Compare the first burst in a fresh Player with a replay from 11 s. Count actual
  worker bitmap presentations, not only drawing requests. Record the delay to
  the first bitmap and check that the layer clears at the end of the burst.
  Verify that the warm-up bitmap closes without presentation. Hold one worker
  reply past 600 ms and check local painting. Verify one retry after 500 ms
  without drawings, no retry after a second timeout, and cleanup during a
  track switch. Check aggregate `subtitle-worker` records with diagnostics on
  and their absence with diagnostics off.
- In Media Details, interrupt subtitle picker opening with Play, then repeat after
  selecting a track. In Player, verify LEFT and RIGHT move between enabled actions.
  Check rapid Back, normal popup dismissal, pointer-to-5-way transitions, and
  returning to Details. A removed popup must not block focus in the next panel.
- Set subtitle X/Y offsets, then toggle `Apply Offsets to Entire Styled Layer`. Compare
  lightweight ASS, an external ASS renderer, and PGS. Verify authored signs and dialogue
  move together only when enabled. Verify clips remain aligned and offsets are not doubled.
  Ordinary top and middle captions must retain their positions. Repeat with Player
  controls shown and hidden in Classic and Elegant themes on supported webOS versions.
- Select libbitsub for a PGS subtitle track, then repeatedly return to Details during
  subtitle initialization. Include declining an unsupported-audio switch, remote Back,
  and rapid item replacement. Verify no global `null.load` error, stale loaded callback,
  or subtitle canvas remains. Verify ordinary PGS playback still works afterward.

### Login and account recovery

- Resume an expired saved account, then return from credentials with Back. Verify the
  saved account no longer shows `Opening...`.

- Return a non-JSON `400` or `401` response from the authentication endpoint. Verify the
  Login panel reports the HTTP failure instead of a JSON parser error.

### Browse, Home and Watchlist

- On Home, Watchlist, and Calendar rows with overflow, hover clipped cards at both edges.
  Verify each card becomes visible without opening the item or changing vertical scroll.
  Keep the pointer stationary and verify scrolling stops. Leave and re-enter the row, then
  verify another reveal works. Repeat after wheel scrolling and with 5-way LEFT/RIGHT input
  in both themes and all performance modes. Include a legacy TV when available.

- Configure more than eight server Home rows. Scroll with the pointer or wheel while
  the cursor stays between cards. Verify pending rows load and later rows appear.
  Repeat with 5-way input. Verify rows do not reload repeatedly after entering the
  viewport and native lazy artwork loading remains active.

- Log out and sign in with the same account. Verify Home reloads the current rows.
- Fail a built-in Home row request, then restore the connection and return to Home.
  Verify Home retries the request and retains prior successful content during the failure.
- Return with Back after the two-minute freshness period. Verify Home refreshes the rows.
  Verify a successful empty response does not trigger repeated reloads.

- With plugin My Requests unavailable, fail the tag-filtered Items request while the
  unfiltered request succeeds. Verify My Requests uses the bounded fallback scan.
  Return a valid empty filtered response and verify no fallback scan starts.

### Media Details

- Change Favorite, Watched, and Watchlist state outside the current card, then open
  that card. Verify fresh details update all three buttons and the next action uses
  the refreshed state. Repeat with a movie, episode, and series.
- Delay details loading and complete a local item action. Verify the late details
  response cannot revert that action and can still refresh the other flags.

- Delay a season request and select an old episode with pointer and 5-way input.
  Verify the new season owns the selected episode and audio/subtitle track metadata.
- Switch seasons twice and let the earlier request finish last. Verify the latest
  season remains selected.
- Toggle watched or favorite state twice while episode or season lists load. Verify
  the lists remain populated and the next visit retrieves current user data.

- On a standalone episode page, change watched and favorite status, then open the
  parent series immediately. Verify badges, season state, and resume selection refresh
  without waiting for the cache TTL. Repeat when navigating away before the save ends.
- In the sideways episode layout, hover a clipped card at each row edge. Verify the row
  reveals the card without selecting an episode or changing vertical scroll. Keep the
  pointer stationary during the animation and verify scrolling stops. Move between card
  actions and verify the row does not repeatedly scroll. Repeat with pointer and 5-way
  input in both themes and all performance modes.
- Switch between saved users while opening the same series. Verify watched badges and
  resume selection belong to the current user. After playback, reopen the series and
  verify updated progress without waiting for the request-cache TTL.
- Open Media Details with 5-way input and return from a picker. Verify initial and forced
  focus uses `Audio -> Subtitle -> Play` and never selects Favorite or Watched as fallback.
- Use a file whose default subtitle language differs from the preferred language. Verify
  the file default is selected when no saved or preferred-language choice matches. Verify
  saved and global `None` still turn subtitles off.

### SyncPlay and optional JellyWatchParty integration

Test native SyncPlay independently. Use a configured JellyWatchParty server for room checks.

- Return a `404`, malformed, disabled, or `auth_enabled=false` token response. Verify
  JellyWatchParty remains hidden.
- Test room creation, password-protected join, leave, reconnect, and host transfer.
- Test ready, buffering, Play, Pause, and Seek synchronization.
- Verify the room accepts 500-character input and retains at most 50 messages.
- Enable `hide_native_sync_button`. Verify Breezyfin hides the native SyncPlay action.
- Verify Breezyfin does not persist JWTs, passwords, or chat messages.
- Cause token refresh to fail. Verify the panel shows an unavailable state with Retry.
- Press Back during a pending room-item lookup. Verify the completed lookup cannot open
  Player.
- Open the SyncPlay queue-replacement decision and WatchParty popup with 5-way input.
  Verify the decision and WatchParty surfaces focus their first actions, pending actions
  cannot be submitted twice, failures remain visible, and the suspended-playback
  notification never steals focus.
- Reconnect SyncPlay while a newer `PlayQueue` update is arriving. Verify the delayed
  group lookup cannot restore an older item, queue revision, or participant session.
- Fail same-item SyncPlay resume after selecting explicit tracks. Verify a later resume does
  not reuse those failed local track options.
- Delay a SyncPlay resume request, then leave the group, switch users, replace the server
  session, or receive a newer reconnect. Verify the stale completion does not enter follow
  mode or clear newer notices and playback options.

### Optional Breezyfin Home companion

Use the separate companion app or launch fixtures from [HOME_LAUNCH.md](./HOME_LAUNCH.md).
These checks do not apply to ordinary built-in Home rows.

- Launch a Home card with the client closed, browsing and already playing. Confirm a matching
  item is not restarted. Confirm Player Back returns to Details, then Breezyfin Home.
- Compare Home and in-app playback for resume, multiple audio languages, subtitles Off,
  forced/preferred subtitles, source versions and HDR/DV or subtitle consent.
- Use mismatched server/user sessions and expired credentials. Confirm Choose account closes
  the popup before sign-in; matching sign-in continues playback. Cancel and Back must abandon it.
- Delay server/item requests, then cancel, hide the app, change account or launch a newer card.
  Confirm stale results cannot open Player. Repeat with an existing SyncPlay group and preserve
  its normal queue-replacement decision.
- Verify launch requests contain no credentials or media URLs. Test malformed parameters,
  duplicate request IDs, unavailable items and ordinary app-icon launches.
- Return missing server identity or an unavailable item for a Home launch. Verify the
  notice identifies the validation failure. Reject a lookup and verify the notice uses
  generic guidance without raw exception text. Cancel or launch a newer card before the
  old lookup fails. Verify the old failure cannot replace the current notice.
- Receive a Home relaunch while Breezyfin is already hidden. Confirm preparation waits for
  foreground. Hide during server/item lookup and return; no loading notice may remain stuck.
- Open a Home item, then use Settings cache wipe with and without keeping login. Confirm the
  reload cannot replay the old Home request or reopen its account notice. A new Home card
  activation must still work.
- Recover from a crash with missing or expired saved credentials. Complete manual sign-in,
  then activate a fresh Home card. The old crash action must not block playback or restore
  another account's navigation. Repeat with an unavailable user lookup and Return Home recovery.
