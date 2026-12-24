# Changelog

All notable changes to Breezyfin are documented in this file.

## Unreleased

## 0.2.3

### Added

- Added configurable native-HLS startup timing with a ten-second default and bounded
  choices from five to thirty seconds. Changes apply to the next playback attempt.
- Added contextual help for technical playback and subtitle settings, including help for
  disabled controls.
- Added dimmed scene previews during audio changes when Jellyfin provides trickplay
  images for the selected media version. The player retains the preview while
  replacing the stream to reduce flashes of fallback artwork.

### Changed

- Shared Settings popup framing and selected-option presentation for bitrate, subtitle
  renderer, and startup-timeout pickers.
- Clarified supported webOS versions and separated optional server integrations in README.

### Fixed

- Refreshed saved progress on Continue and preserved the requested position when
  webOS resumed at an earlier keyframe. Playback stays covered and muted while
  the player checks for progress.
- Updated the Play or Continue label when returning to Media Details.
- Turning off subtitles no longer restarts playback unless the subtitles are
  burned into the video.
- Accepting an audio alternative that is already playing no longer reloads the
  stream. Playback resumes only if it was playing before the prompt.
- Preserved the paused position and subtitle selection when accepting an alternative
  audio track. Improved recovery from stalled native and HLS playback.
- Prevented repeated Player cleanup from overwriting the saved resume position with
  a second stop report at zero (#44). Pressing Back while a replacement stream
  loads now preserves the intended position.
- Fixed Direct Play ignoring selected audio when Jellyfin reports the requested
  track as its default. Added a one-time server retry and an audio-only conversion
  option for compatible server streams.
- Matched equivalent audio and subtitle language codes across Jellyfin and the player.
  Direct Play can select Korean when Jellyfin reports `kor` and webOS reports `ko` (#43).
  A shared track title or position no longer overrides a conflicting language.

- Kept matching multi-layer ASS lyric foregrounds fixed with their animated coloring
  when Player controls appear, without disabling controls avoidance for ordinary styled dialogue.

- Temporarily shifted unpositioned top and bottom Lightweight ASS dialogue clear of visible
  playback controls, preserving authored margins, stacked spacing, saved offsets, and fixed signs
  or lyric effects. Dialogue returns to its original position when controls hide.

- Recognized comment-prefixed ASS override blocks and kept consecutive transforms
  separate. Preserved static versus animated properties and source-ordered interpolation
  without rendering override comments or drawing coordinates as caption text.

- Kept authored ASS margins relative to the visible video stage instead of adding theme
  caption insets. Preserved source typography, alignment, and styled-layer offset behavior.
- Preserved supported caption markup across ASS alignment and style overrides, scaled
  managed captions uniformly, and inferred incomplete ASS script resolutions as a pair.

- Prevented the playback-start watchdog from preempting longer eligible native-HLS
  fallback windows. Explicit errors and HDR/DV fallback restrictions remain unchanged.
- Suppressed skip and next-episode prompts during loading, incomplete startup, errors,
  playback decisions, and audio transitions, including hidden-prompt focus and Back handling.
- Made technical Settings help actions compact circular question-mark buttons.
- Prioritized supported audio in the explicitly selected track's language before the saved
  preferred language when proposing a compatibility switch. Confirmation remains required.
- Prevented deferred libbitsub PGS parsing from accessing a disposed parser after leaving
  Player, including when declining a proposed audio-track switch.

## 0.2.2

### Added

- Added account-bound playback launches from Breezyfin Home, with server and user
  validation, fresh progress lookup, and the existing playback preference and consent flow.
- Added custom subtitle colors and horizontal and vertical offsets, with an option
  to move the entire styled subtitle layer.

### Changed

- Reworked Media Details into focused page, section, data, and navigation modules.
- Improved Home row loading and artwork delivery. Rows load when they enter the viewport
  independently of artwork activation, and artwork retains native lazy loading.
- Retained audio and subtitle choices per series or movie, with global preferences
  and file defaults as fallback choices.

### Fixed

- Restored pointer reveal for clipped cards in Home, Watchlist, Calendar, and sideways
  episode rows without changing focus, selection, or vertical scroll.
- Preserved specific Home-launch validation notices and rejected stale launch completions
  after cancellation, session replacement, hiding, or a newer request.
- Prevented retained Home launch parameters from replaying after reload or cache clearing.
- Released failed session-restoration and crash-recovery attempts so new Home launches
  can proceed after sign-in.
- Preserved current Media Details selections and user flags during delayed requests and
  invalidated parent lists after episode changes.
- Bound Home content freshness and retries to the authenticated session.
- Corrected styled subtitle offsets and fitted the first dialogue cue after subtitle gaps.
- Prevented Settings tab changes from retaining the previous tab's scroll height.

### Security

- Updated the runtime `follow-redirects` dependency to 1.16.2 to address
  [GHSA-mrwp-f3q8-3g9p](https://github.com/advisories/GHSA-mrwp-f3q8-3g9p).

## 0.2.1

### Changed

- Added Jellyfin Quick Connect to connected password-login and expired-account recovery
  forms, with the shared wind loading status, bounded polling, cancellation, and
  TV-focused Back and Retry actions.
- Changed expired saved accounts to reopen the credential form with the username filled
  in instead of requiring Add User.
- Replaced legacy Jellyfin authentication headers and lowercase API-key query parameters
  with the standard forms required by Jellyfin 12 while retaining Jellyfin 10 compatibility.
- Migrated successful authentication and session restoration to the managed multi-server
  store while retaining the bounded legacy-session migration path for older installs.
- Hardened generated managed-server identifiers with Web Crypto when available and a
  uniqueness-only fallback for legacy webOS runtimes.
- Made selected audio, subtitle, and filter options use one persistent Selected marker
  and consistent active styling.
- Kept explicit in-player audio and subtitle choices authoritative over cross-episode
  track intent. HLS.js commits changes only after its switch event; native runtime audio
  changes prepare and swap a server-selected source instead of guessing decoder readiness.
- Rewrote repository documentation in controlled technical English and verified the
  documented architecture, commands, checks, and plugin terminology against current
  behavior.

### Fixed

- Prevented reconnecting and Add User flows from retaining a stale session-expired notice.
- Prevented late `401` and `403` responses from an old runtime session from expiring a
  replacement session, including when Jellyfin reuses the same device token.
- Prevented optional plugin capability authorization failures from expiring the active
  Jellyfin session or blocking the rest of the client.
- Added status-aware login failures for non-JSON Jellyfin responses so reverse proxies and
  incompatible servers do not surface an unrelated JSON parser error.
- Stopped native webOS Direct Play startup from waiting for `canplay` before requesting
  playback. When startup makes no progress, Breezyfin communicates one Direct Play to
  Transcode recovery attempt.
- Separated native and HLS.js source ownership. HLS.js is no longer reset after
  attachment, waits for a current buffered fragment, and gives cold server subtitle
  transcodes an independent bootstrap deadline.
- Isolated native media events, HLS.js events, timers, and recovery callbacks by playback
  source generation.
- Serialized Jellyfin playback start, progress, pause, seek, and stop reporting.
- Kept PlaybackInfo-selected audio and subtitle tracks authoritative through Player startup.
- Fixed same-item audio reloads being remapped back to a previous episode's semantic
  language intent, and restored the complete selected surface in track pickers.
- Prevented Media Details from displaying an explicit audio choice before native webOS
  selected the requested track. Initial Direct Play now discovers the native
  track before startup or falls back to a communicated server remux/transcode.
- Added generation-bound native audio replacement with position restoration, rollback to
  a paused state, persistent switching feedback, control locking, and SyncPlay clock
  authority.
- Hardened audio replacement handoff so paused progress is a real reporting barrier,
  prepared mount waits are cancellable, superseded/failed Jellyfin sessions close once,
  and transient toasts cannot evict the persistent switching status.
- Bounded the audio-switch paused-progress barrier and prevented stale initial native-audio
  fallback work from restarting replaced playback.
- Bound transcode and subtitle recovery restarts to their originating item, playback
  generation, and load request so stale teardown continuations cannot restart newer media.
- Allowed SyncPlay readiness after source preparation without waiting for native media
  readiness events that may require authoritative group playback to begin first.
- Fixed authoritative SyncPlay resume after startup, reported Ready after completed seeks,
  and kept playback at 1x on runtimes that do not support rate-based drift correction.
- Cleared initiating-client track options when same-item SyncPlay resume fails.
- Routed session rebuilds through the shared recovery transaction, restored native-audio
  fallback availability after explicit Retry, and prevented stale SyncPlay resume requests
  from changing current membership state.
- Replaced ambiguous startup format errors on confirmed transcodes with bounded
  server-transcoding guidance and optional systemd/FFmpeg diagnostics.
- Aligned Watchlist loading and empty states across native and plugin-backed tabs.
- Kept Media Details primary-action hover and 5-way focus foregrounds consistent without
  allowing stale pointer hover to override the focused foreground.

## 0.2.0

### Added

- Added Breezyfin plugin capability discovery with per-session invalidation.
- Added optional server-defined Home rows and a native Jellyfin Likes Watchlist.
- Added Discovery and Calendar panels backed by authenticated plugin contracts.
- Added a shared Jellyfin WebSocket lifecycle with user-data cache invalidation.
- Added native Jellyfin SyncPlay group browsing, playback synchronization, participant
  state, and queue controls.
- Added authenticated JellyWatchParty room browsing, host-controlled playback
  synchronization, participant state, and bounded chat.

### Changed

- Prepared client metadata for the coordinated `0.2.0` release candidate.
- Kept provider communication on the server. The TV client uses only Jellyfin URLs and
  authenticated plugin URLs.
