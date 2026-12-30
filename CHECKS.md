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

- Start with Diagnostics off. Confirm optional logs, overlays and subtitle sampling
  stay off. Enable Diagnostics, reproduce playback, and inspect Logs for redaction.
  Turn Diagnostics off again. Recovery and subtitle fallback must still work.
- Compare performance on the same device, item and settings with Diagnostics off.
  Record explicitly when the measurement requires an overlay.
- Verify idle screensaver activation during browsing, suppression during playback,
  and dismissal with the remote without activating the underlying control.

### Browse performance checks

- Run `node --test scripts/benchmarks/*.test.mjs scripts/benchmarks/*/*.test.mjs`.
  For TV comparisons, use the same device, profile, content and input intervals.
  In the inspector, use [matchedRoutes](scripts/benchmarks/measure.mjs) with
  `control: domControl({active, key})`. Start at card zero in the three-column
  Movies grid. For Home, add `row: 'Continue Watching'` to the control and
  `horizontal: true` to the route. Send keydown and keyup to the focused card.
  The `active` check must confirm the test account, panel, focus and absence
  of playback. Discard interrupted runs, including remote takeover.
- Compare first and repeat runs. Record callback gaps separately from focus,
  artwork readiness and motion after release. Check geometry in a separate pass.
  A visible card with pending artwork is not an empty viewport.
- Record the [Library profile](HELPERS.md#getlibrarygridprofile). Test separate
  presses, a held key, rapid reversals, the wheel and a visible Magic Remote
  pointer. The pointer must override a pending destination. OK must not open
  a stale target. Check the last partial row, a single row and all columns.
- Cross a page boundary and reverse. A slow append must show a spinner, a fast
  one must not. Stop after a short final page. Switch libraries during a request
  and check for stale rows. Open an appended card and verify focus after Back.
- Recycle cards with pending and failed images. Check alternate URLs, loading
  hints and placeholders. Check all corners, borders, badges and progress on
  portrait and landscape cards. Old artwork must not appear on a new card.
- Open Filters in Library, Favorites and Home View More. Back must discard
  changes and restore focus. Done must apply changes once, even without transitions.
  Check image layer hints during filtering, suspension and wake. Verify that
  wake does not move focus or leave an empty grid.
- Change Search terms and filters during pagination. A late response must not
  replace current results. Fail the first page, then an append. Check the error,
  retained results and retry offset. Verify Clear, Back and focus restoration.
- In Settings, change tabs before the next section loads. Reveal the next section
  with DOWN and the wheel. Check the first and last controls and scroll bounds.
- Enter Favorites actions and open Details from different Home rows. Check the
  current item after card reuse. Verify playback-first focus, section restoration
  and Back on key release. One Back press must close only the topmost popup.

### Player controls

- Test track lists with 19 and 20 options including Off, paused and playing.
  Alternate audio and subtitles. Navigate past the viewport, select a track,
  press Back and reopen. Check long labels, initial focus and immediate DOWN.
  Verify progress catches up on close and subtitle timing continues.
- Interrupt a Details picker with Play. Check LEFT and RIGHT in Player, pointer
  takeover and Back to Details. A removed popup must not block focus.
- Hide and reveal controls around a seek and episode change. Hidden controls
  must not receive focus or taps. When paused, UP or DOWN must restore Play
  if no other action owns focus. A pointer reveal must not force focus.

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
- Compare dense Lightweight ASS with subtitles Off on the same stream. Check the
  first burst and a repeat seek. Record long tasks, frame gaps and time to the
  first presented bitmap, not only drawing requests.
- Compare Canvas with SVG for clipping, layer order, outlines, rotation, fades,
  offsets and mixed resolutions. Check lyric alignment across resize and seek.
  Compare `data-drawing-count` plus remaining SVG drawings with the reference.
  A static cue, pause or buffering must not drive extra animation frames.
- Inspect `data-drawing-backend` with a working worker, a blocked worker and
  an unavailable 2D context. Warm-up must not display a frame. Delay a worker
  reply past 600 ms. Verify local rendering, one retry after 500 ms without
  drawings and no retry after a second timeout. Check `subtitle-worker` logs
  only with Diagnostics on.
- Seek, suspend, change tracks and select Off. Check that drawings clear between
  bursts and that stale frames do not return after a track change.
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

- Delay the profile response for account A. Switch to B, switch back to A or
  sign out before the response arrives. Neither saved name nor avatar may
  change. A new request for the active account must still update its profile.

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

- Return to Home through Back, the toolbar and refresh. Toggle cached rows and
  delay My Requests. Check focus, the empty state and the return of Elegant
  glass after scrolling. Check loaded, pending and missing posters on light
  and dark backdrops. The gradient must stay inside the poster on focus and hover.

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

The development build at `e7acc86` and Home 0.5.23 passed the five
[batch authorization checks](#batch-authorization-on-the-tv) on the C2.
The version string 0.2.3 alone does not identify a compatible client.
Confirm playback v2, one-use intents v1 and profile linking v3 before testing.

Use the separate companion app or launch fixtures from [HOME_LAUNCH.md](./HOME_LAUNCH.md).
These checks do not apply to ordinary built-in Home rows.

- Launch a Home card with the client closed, browsing and already playing. Confirm a matching
  item is not restarted. Confirm Player Back returns to Details, then Breezyfin Home.
- Compare Home and in-app playback for resume, multiple audio languages, subtitles Off,
  forced/preferred subtitles, source versions and HDR/DV or subtitle consent.
- Use mismatched server/user sessions and expired credentials. Verify the popup closes
  before manual sign-in. Matching sign-in continues playback. Cancel and Back must abandon it.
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

## Home profile link v1

Use a test account and a compatible Home helper. Follow [the handoff](PROFILE_LINK.md).
Check cold and warm starts with the pointer and 5-way input. Confirm that Cancel
has focus before approval. Test Back, stale codes, duplicate launches, a different
server, sign-out, session replacement, hiding and active playback. No rejected
request may authorize a new session. Check an in-flight cancellation separately
because the server may already have approved the code. Verify that only Home
changes profile after confirmation. Then launch a normal media card and check
Player Back, Details focus and Home. Keep secrets and codes out of test reports.

## Batch linking

Check v1 compatibility and v2 with three saved accounts on one server. Test
Classic and Elegant, 5-way and pointer. Verify separate focus and selection,
Back from review, active-only preselection, Select all and stop confirmation.
Check inactive, expired, removed and different-server accounts. Confirm that
Home receives partial results and the active client session remains unchanged.
Test actual webOS backgrounding, resumption, timeout and normal media playback
after save or cancellation. Use disposable accounts for revocation tests.

## Home launch remote navigation

Cold-launch and relaunch from Home in both themes. With the pointer hidden,
move across profiles, skip expired cards, move down to actions and back up,
then review and return. Change from pointer to remote during review. Confirm
that the shelf beneath never moves. With a different playback account, move
between Switch account and Cancel. Verify Back, cancellation and restored focus. Check normal playback and Player Back.

On the link selection, review and account mismatch screens, navigate with
arrows for longer than the idle delay. The screensaver must stay off.
Then wait for idle. Press one arrow to wake. Check that focus and selection
stay on the same control and that the next arrow moves focus. Repeat with
Back, OK and a pointer click. The wake event must not dismiss the view or
approve a link. Verify the Active and Selected badges independently.

### Local Home authorization storage

Run `npm run test -- --watch=false --runInBand homeAuthorization serverManager`.
Check legacy migration, session replacement, transient outages, confirmed
expiry, cache retention, isolation, failed writes and cancellation during grant.
On a TV with saved logins, update the client and verify the active account and
other saved profiles survive restart. Switch away and back. Verify that Home
still asks on mismatch and that Cancel and Back leave the account unchanged.
Check Quick Connect separately. Use a disposable account for sign-out and
reauthentication. Do not copy tokens or raw saved records into test reports.

### Home permission controls on TV

Compare focus traversal on Info and Integrations with the same accounts,
theme and animation settings. On Integrations, focus the three account actions
and Revoke all, then return in reverse order without activating them. Check
that permission badges have no backdrop filter. Record frame intervals and
compare with the previous build on the same TV.

1. Test Classic and Elegant with pointer and directional input. In Settings →
   Integrations, check helper status and the Automatic switching Off button.
   Confirm that the tabs and account controls remain reachable with long names.
2. Select Allow on the active profile. Check initial Cancel focus. Press and
   release Back once. Settings must stay open with focus on Allow. Confirm
   Allow. Restart the client and verify the saved badge.
   Switch to another account. Verify that revocation needs no account change.
3. With automatic switching off, launch a Home card for a different account
   without saved permission. Check initial Switch account focus. Press OK once.
   The account must switch without saving permission. Return to the original
   profile and relaunch the card. Use Up, OK and Down to select consent.
   Cancel or Back must discard the draft. Retry and confirm with consent.
   Check playback and the saved badge. With automatic switching still off,
   the next mismatch must require confirmation.
4. Verify single and bulk revocation, failed persistence and unavailable helper
   states. Hide the app during verification. Check that stale work cannot grant.
   Check receiver audio, Player Back, screensaver wake and SyncPlay guards.
5. Use disposable profiles to check expiry, replacement, sign-out and removal.
   Preserve the validated Home 0.5.19 installation for this client-only trial.

### Signed Home switching

1. Install the matching helper, Home 0.5.21 and client. Use two disposable
   accounts. Check the full Switch account label in both themes with pointer
   and 5-way input. Verify Cancel focus, Back and return focus on pairing.
2. Compare the Home Media and Breezyfin Integrations codes. Enable only on
   a match. Restart each app. Verify an allowed target switches directly,
   resumes its own item and returns to Details. Check audio and subtitles.
3. Disable pairing or revoke the target permission. Expect confirmation.
   Repeat with a changed key, expired proof, missing Web Crypto and an
   interrupted write. A rejected helper intent must stop playback.
4. Hide the client during lookup. Repeat with a replacement request, session
   expiry, active Player and a group on a second client. Check SyncPlay and
   JellyWatchParty separately. Group membership and playback must not change.
5. Verify the ask policy always prompts on mismatch. Check unpairing, key
   replacement and pairing again after clearing disposable Home storage.

### Private Home playback v2

Use a real Home registration for positive checks. Direct launch fixtures without
registration must fail before sign-in or playback. With a fresh request ID for each
case, test changed item, user, server and URL, helper restart, expiry at 30 seconds,
missing bridge and a reply after four seconds. Check that the account stays unchanged.
Test replay at the helper independently of the inbox. Verify one consumption through
a matching login or confirmed switch. Hide or replace the request during verification
and check that a late response cannot open a prompt or Player.

Install the matching trial pair. Follow the caller checks in Home CHECKS.md.
Exercise a cold launch and a warm relaunch with the same account, then a different
account. Verify the account prompt and Cancel. A v1 message, an extra nested caller
claim or a reserved policy must fail before item lookup. Verify ordinary tile
launches and Quick Connect independently. Do not log request bodies or tokens.

### Confirmed Home account switch (Home 0.5.17)

1. Save accounts A and B on one server with different progress for the same item.
   Start on A in Breezyfin. Request B from Home on cold and warm starts.
2. Check both portraits, initials on image failure, names and Current/Requested
   badges in both themes. Verify initial focus on Switch account, directional
   navigation, pointer input, first screensaver wake, Cancel and Back.
3. Confirm once. Verify no account picker appears. Check B's resume position,
   audio, subtitles, playback reports, Details and Home. Reopen Breezyfin and
   verify B persists. Check A's history stays unchanged. Repeat B to A.
4. Cancel during slow validation. Test a newer card, network loss, target
   removal, expired credentials and a different server. Verify Retry, Sign in
   again and Choose server where applicable. Do not remove real accounts for
   failure tests. Use disposable profiles.
5. Check active Player, SyncPlay and JellyWatchParty individually. A mismatch
   must leave the session intact. Stop playback or leave the group manually
   and retry. Confirm a denied item after switching keeps B active.
6. Recheck linking with the permission checkbox clear and ordinary app
   launches. Neither action may add a permission. Test batch consent separately.

### Batch linking v3

Use disposable profiles on one server. Test three selected accounts and a
subset, an empty Home and renewals. Compare the first pairing code. Verify
Back focus on review, pointer and directional input, and screensaver wake.
Press and release Back once during review. The selection screen must stay open.
Cancel at Home Save and verify no new grant. Leave the checkbox clear and
verify existing grants survive. Repeat with consent. Confirm Home returns
after the signed receipt and displays the actual results. Test an expired
account, revocation during handoff, a mismatched key, failed storage, and
client eviction. Check the original active account, playback and group
membership before and after linking. Repeat a normal card launch.

## Batch authorization on the TV

Use three disposable profiles on one server. Keep the existing pairing.
Record the active account and permissions before each check.

1. Revoke the three grants. Link all three with automatic switching selected.
   Save in Home. Verify the brief return to Breezyfin and three **Automatic** badges.
2. Launch a card from each Home profile. Verify the matching playback account
   and watch history without an account prompt.
3. Revoke one grant. Repeat with consent and cancel before saving in Home.
   The revoked account must still require confirmation. The other grants must remain.
4. Renew all three with the option clear. Verify the same permission split
   and confirm that the revoked account still prompts on playback.
5. Check the approval text, codes, result badges and focus on **Done**.
   Test Back, directional keys and the pointer across both app transitions.

The five checks passed on the C2 with Home 0.5.23 and Breezyfin development
commit `e7acc86`. The extra transition after Save was acceptable. This result
covers the paired flow. Test first pairing, interrupted saves, partial failures
and the full HDMI, audio and power sequence separately before release.
