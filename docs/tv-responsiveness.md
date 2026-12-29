# TV responsiveness

## Baseline

Installed 0.2.3 development build, webOS 25, Chromium 120, 1920 x 1080,
Elegant, Normal, diagnostics enabled, performance overlay off. The build was not
byte-identical to the archived stable IPK. Use a test profile and the same media.
Use the inspector to sample animation frame intervals and long tasks over 50 ms.
Synthetic keys exclude physical remote latency. Two animation frames after dispatch
approximate UI response, not presentation time or decoded video FPS.

| Scenario | Baseline |
| --- | --- |
| Home idle, five rows and 51 images | 17 ms median frame interval |
| Home return from Search via toolbar | 875, 1104, 1106 ms to first row |
| Home horizontal, 7 right and 7 left at 330 ms intervals | 81 ms p95 frame interval |
| Home vertical, 4 down and 4 up at 550 ms intervals | 92 ms p95 frame interval |
| Search "star" alternating with "star w" | 1087-1104 ms and 746-748 ms to results |
| Search larger response | 150-241 ms network, 347-430 ms from response to grid |
| Player controls hidden, debug hidden | 37 ms maximum interval over 3 seconds |
| Audio selector open while playing | 521-647 ms to options |
| Subtitle selector, 72 options including Off | 1699 ms playing, 697 ms paused |
| Subtitle selector, 4 down and 4 up at 330 ms intervals | 5340 ms playing, 2650 ms paused |
| Same sequence, worst two-frame response | 749 ms playing, 58 ms paused |

Use Spirited Away, SDR DirectPlay, Japanese audio and subtitles Off. Hide extended
debug during selector tests. Measure option availability independently of the controls
reveal. Test a warm and cold list. Verify actual focus changes, not only DOM presence.
Compare time to first row and final content separately. Record request counts when
the grid stays mounted. Do not use the old grid disappearance as a completion signal.

The TV exposed WebGL 2 and OffscreenCanvas. Availability alone does not establish a
faster renderer. Isolate input, JavaScript, layout, image decode and compositing costs
before replacing DOM controls or adding graphics resources.

## Performance branch measurements

Develop-channel IPK SHA-256:
`dc6689b38f5bcfc6d11cf3f046852ff97bacd2605d0dfe3f35fc1f0346f3becb`.
The TV entry point and JavaScript matched the packaged files. The same test account
had five Home rows and 51 image elements. The Continue row order changed after playback.
The measurements are short samples, not statistical guarantees.

| Scenario | Candidate |
| --- | --- |
| Warm toolbar return to first Home row | 519, 465, 396 ms; no matching Items requests |
| Home horizontal and vertical p95 frame interval | 52 and 48 ms |
| Search "star" and "star w" | 880-987 ms and 577-601 ms |
| Largest Search task, larger query | 303-368 ms |
| Player hidden, 3 seconds | 34 ms maximum frame interval, no long tasks |
| Controls reveal, playing | 284-529 ms |
| Audio selector opening and playing p95 interval | 575 ms and 48 ms |
| Subtitle selector opening | 408 ms playing, 169 ms paused |
| Subtitle selector playing p95 interval | 45 ms, eight mounted options |
| Eight subtitle inputs | 2728 ms playing, 2658 ms paused |
| Worst two-frame response for eight inputs | 115 ms playing, 47 ms paused |

The first resume retried through Jellyfin. Exclude that attempt from the DirectPlay
comparison. With 330 ms input spacing, focus reached every option through 14 Down
and 14 Up inputs and returned to Off while playing and paused. At 230 ms spacing,
two inputs had no synchronous focus change. Verify accelerated remote repeats manually.

On the first candidate, changing only CSS mode attributes produced vertical p95
intervals of 60 ms (Normal), 38 ms (Performance) and 18 ms (Performance+). This
did not change the JavaScript rendering profiles. With 17 badge filters, a repeat
measured 40 ms without badge blur, 58 ms with blur and 35 ms without it.
Temporary row containment did not consistently outperform removing blur.
The Search popup lost both visible filters under Performance+ styling.
The dashboard exposed 19 loaded images when sampled. Their natural dimensions
would require about 18 MiB at four bytes per pixel, not a measured GPU allocation.

## Combined branch measurements

Phase 21 used the installed Phase 20 develop build and the baseline TV settings.
Home had five rows and 51 images. The inspector dispatched keys and checked
focus. The run did not test physical input, visible frames or audio sync.
All times are in milliseconds. The paired Player values are in run order.

| Scenario | Original baseline | Phase 21 |
| --- | --- | --- |
| Home idle median interval | 17 | 17 |
| Warm Home return to first row | 875, 1104, 1106 | 357, 295, 278 |
| Home return to all five rows mounted | Not recorded | 1729, 1495, 1574 |
| Horizontal / vertical p95 interval | 81 / 92 | 54 / 57 |
| Search "star" | 1087-1104 | 814, 754 |
| Search "star w" | 746-748 | 577, 592 |
| Player hidden controls, maximum interval per 3 s | 37 | 89, 33, 36, 33 |
| Audio options while playing | 521-647 | 587, 857 |
| Subtitle options while playing | 1699 | 387, 308 |
| Subtitle options while paused | 697 | 101 |
| Eight subtitle moves while playing | 5340 | 2891, 2932 |
| Worst two-frame response while playing | 749 | 158, 317 |
| Eight moves / worst response while paused | 2650 / 58 | 2660 / 46 |

Home moved focus on all 22 steps. The inspector recorded no matching Items
or NextUp requests on warm returns. Row mounting does not measure image decode.
Each settled search sent one request. Measure the changed, enabled grid, not
the previous results. For "star", network time was 143 and 136 ms. The grid
took another 312 and 261 ms after the response.

Spirited Away used SDR DirectPlay, Japanese audio and subtitles Off. Selector
times exclude controls reveal. The subtitle list mounted eight options.
A separate paused run moved from Off through indices 21-34 and back without
skipping a focus target. During playback the two short navigation runs had
p95 frame intervals of 118 and 171 ms. Faster list opening does not establish
consistent input latency or an audio selector improvement.

### Worker ownership probe

The Phase 23 feasibility probe transferred a detached 2 x 2 canvas to a worker.
The worker drew an opaque pixel and read alpha 255. Both main-thread
`getContext('2d')` and width assignment raised `InvalidStateError` on the
transferred element. A direct presentation prototype would need worker-side
resize and a separate fallback surface. Keep the current visible canvas on
the main thread. The probe did not measure compositor latency or throughput.

## Player selector comparison

Phases 24-26 compared the installed Phase 20 build with develop IPK SHA-256
`c0afbf92a5fe306310e064ac24c1c18185d04be8f96e66824752da25406dc2d4`.
The installed entry point, main bundle and drawing worker matched the IPK.
Two baseline Continue attempts used server playback. Exclude both attempts.
Start Spirited Away at zero on each build with Japanese FLAC #1, subtitles Off,
SDR DirectPlay and extended debug hidden. Pause between runs. Resume muted,
wait for controls to hide, then reveal controls and open audio before subtitles.
Measure milliseconds from each click to mounted options and first focus.

| Three playing runs (ms) | Phase 20 | Phase 26 |
| --- | --- | --- |
| Controls reveal | 90, 167, 117 | 86, 225, 147 |
| Audio mounted | 225, 475, 315 | 147, 278, 164 |
| Audio focused | 266, 585, 402 | 186, 331, 213 |
| Audio worst two-frame response | 197, 170, 207 | 122, 147, 80 |
| Subtitle mounted | 424, 181, 312 | 266, 392, 133 |
| Subtitle focused | 515, 272, 412 | 354, 475, 186 |

The virtual audio list mounted eight of 20 options. The previous list mounted
all 20. Both selectors moved four rows down and back at 330 ms intervals in
every run. A separate paused check moved from audio 1 to 15 and back to 1.
The samples support virtualizing 20 options. They do not establish an
improvement in control reveal or a threshold for shorter lists.

Two toolbar returns per build reached the first Home row in 262 and 231 ms
before the change and 313 and 277 ms after the change. Search returned 24
mounted items for "star" (974 and 1005 ms before, 965 and 1068 ms after)
and three for "star w" (1144 and 760 ms before, 670 and 658 ms after).
Repeat with physical input before drawing conclusions about perceived latency.

## Home, controls and Search

Phases 27-29 compared Phase 26 with develop IPK SHA-256
`b53cd5281a50e2fed1b3bd43fd432619102e29374b6d33fce1ba3d94139be59d`.
The installed entry point, main bundle and drawing worker matched the IPK.
Use the same profile, Normal mode and muted Spirited Away DirectPlay setup
as the selector comparison. Hide extended debug and dismiss the intro prompt.
Wait for the controls to hide. Press Down, sample the first animation frame
with a nonempty top bar layout rectangle, then sample the next frame.
Press Back between reveals. DOM presence alone no longer indicates visibility.

| Five repeated reveals (ms) | Phase 26 | Phase 29 |
| --- | --- | --- |
| First measurable controls | 89, 73, 176, 173, 114 | 47, 35, 116, 107, 40 |
| Following animation frame | 109, 95, 268, 204, 141 | 76, 61, 186, 156, 69 |

Phase 29 retained the same control bar across all five reveals. The median
time to measurable controls fell from 114 to 47 ms. These measurements do
not cover the initial mount, physical remote latency or displayed video frames.

The three follow-up selector runs opened audio in 387, 445 and 157 ms and
subtitles in 220, 152 and 165 ms. Both menus mounted eight options and
completed all 48 focus changes. Audio took longer than in the Phase 26 sample.
Repeat the comparison with interleaved runs before attributing the difference
to the retained controls.

The paused reveal check found that the primary button component ref could
be null. The final develop IPK SHA-256 was
`1f9dcb39ea70e5f43bdfe773ae72099b35077d1ae674398528f4f0689eae71ec`.
On that build, five repeat reveals took 71, 70, 117, 136 and 44 ms to
measurable controls (median 71 ms). The following frame took 94, 99, 150,
179 and 76 ms from input (median 99 ms). After Back while paused, UP and
DOWN each focused the primary transport action. Hidden controls had no
layout rectangles and rejected focus. Playback stayed paused.

| Three Search cycles (ms) | Phase 26 | Phase 29 |
| --- | --- | --- |
| "star" to enabled results | 888, 1057, 802 | 883, 794, 735 |
| "star" network | 234, 226, 140 | 135, 141, 138 |
| "star" response to results | 296, 465, 307 | 389, 297, 241 |
| "star w" to enabled results | 577, 617, 708 | 596, 592, 669 |
| Home toolbar return to first row | 336, 307, 252 | 344, 238, 242 |

Exclude attempts that never left Home after the screen saver. Search mounted
18 instead of 24 cards for "star". Both builds focused indices 0, 6, 12, 18,
24 and back to 0 at 450 ms intervals. The response-to-grid medians differed
by only 10 ms. Network variation accounts for part of the end-to-end change.

## Track selector transitions

Phase 30 used the final Phase 29 build. Alternate audio-first and subtitle-first
sequences. Measure from click to mounted options and initial focus separately.
Measure closing from Back to removal of the options. Use the same muted
Spirited Away DirectPlay setup. Do not select a different track.

Across 32 playing openings, median audio and subtitle mount times were 258
and 245 ms. The first menu in each pair was slower in 11 of 16 pairs.
Both popup types used a 250 ms transform. In 16 paused openings, median
mount time across both types was 106 ms.

Phase 31 used develop IPK SHA-256
`a7cb7f5ccee4b6367a0d7e15872ce9ee23e3cd90378c1c5d8f95144fbbae5dcf`.
The installed entry point, main bundle and drawing worker matched the IPK.
Use temporary mode changes without writing settings. Each mode had eight
playing openings with DOWN and UP and four paused openings. Values are
medians in ms, rounded to the nearest integer.

| Mode | Playing mount | Playing focus | Playing close | Paused mount | Paused focus | Paused close |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Normal | 213 | 286 | 413 | 106 | 138 | 291 |
| Performance | 246 | 246 | 63 | 113 | 113 | 19 |
| Performance+ | 343 | 343 | 92 | 133 | 133 | 18 |

Only Normal retained the 250 ms transform. All 48 playing navigation inputs
reached the expected options. Six additional paused openings accepted immediate
DOWN and restored the focused opener on Back. In Performance mode the video
advanced about three seconds behind each selector. The covered timeline held
its previous value and caught up on dismissal.

The measurements support faster dismissal, not faster mounting. Mode order,
media position and TV workload were not controlled across all runs. The shared
shell resets the list between kinds. Do not infer persistent option reuse or
attribute the timing difference to a single change.

## Phase 32: panel survey

The Phase 31 develop build ran on webOS 25 (Chromium 120, 1920 x 1080)
with TestUser, Elegant, diagnostics enabled and the performance overlay off.
The installed main bundle matched the packaged bundle. Tests used Normal
mode unless specified. The inspector dispatched clicks and directional keys.
Panel timings measure the first observed DOM target, not completed paint.
Navigation timings measure two animation frames after key dispatch. They
exclude physical remote latency. All times are in ms.

| Route | Observation |
| --- | --- |
| Home, Recently Added | Eight RIGHT and eight LEFT inputs per warm run. Median delays: Normal 31, Performance 28, Performance+ 29, Normal 25. All 64 inputs moved focus. |
| Movies | Six DOWN and six UP inputs per run at 480 ms intervals. First median 172, maximum 523. Repeat medians: Normal 132, Performance 38, Performance+ 26, Normal 137. All 48 repeat inputs moved focus. |
| Favorites | First card at 902, 658 and 723. Fetch durations were 262, 191 and 210. Eight horizontal inputs moved focus with a median delay of 34. |
| Watchlist and Calendar | Empty states at 400 and 443. The account had no entries for populated navigation tests. |
| Search | Input to grid: 825 for `star` and 713 for `star w`, including debounce. Requests took 185 and 147. After each response, grid detection took 252 and 210. A separate run traversed indices 0, 6, 12, 18, 24 and back. |
| Media Details | The subtitle control appeared at 535, 516 and 480. The first Home row returned at 434 and 504 without API requests. The longest return tasks took 405 and 472. |
| Settings | Playback tab content changed at 273 and 209. Diagnostics took 309 and 285. Each switch produced one long task without an API request. |
| Player | Four playing selector openings on muted DirectPlay. Median mount 168, focus 218 and close 356. All four DOWN and UP pairs returned to the starting option. |

### Library pagination

Start at index 0 in a three-column library. Move seven rows down and back.
Compare request offsets with the loaded item count and `hasMore`. Shows
requested offset 68 twice. Anime Shows requested offset 77 five times.
A separate Anime Movies trace recorded offsets 0, 30 and five requests at
39. The grid reported 39 items and `hasMore=false` during the extra requests.
The installed request stack for a redundant fetch included the scroll-stop
path in `MediaVirtualGrid`. The grid received new callbacks. The trace does
not identify which layer used stale state. Check both focus and scroll-stop
paths, including the first legitimate next page, before changing pagination.

One longer Movies pass registered 13 focus changes for 14 inputs. The
slower repeat registered all 14. A shorter Normal pass still had a median
delay of 82 without API requests. Mode changes affect both visual effects
and grid overhang. These results do not isolate either cost. Repeat the
comparison after pagination is stable. The Home DOM returned to 687
elements after the survey. DOM counts do not measure retained heap.

## Phases 33 and 34: pagination and landscape cards

The final develop IPK SHA-256 was
`9d1ccba73cc14e2dff05434d06e203fd5c544672b4469d499cc4868e51a561eb`.
The installed entry point, main bundle and drawing worker matched the package.
The tests used the Phase 32 TV, account, theme and two-frame measurement.

The retained-listener regression test reproduced extra requests after an
append. Grid listeners now read committed pagination state. A previous Library
or Favorites query cannot release a newer query's append lock.

| Library | Maximum index | Requested offsets | Result |
| --- | ---: | --- | --- |
| Movies | 18 | 0, 30 | 60 items. Four repeat passes requested no pages. |
| Anime Movies | 21 | 0, 30 | 39 items. No request at 39. |
| Shows | 21, then 48 | 0, 30, then 60 | 68 items. No request at 68. |
| Anime Shows | 48 | 0, 30, 60 | 77 items. The repeat requested no pages. |

Reducing Normal overhang from two rows to one did not consistently improve
Movies navigation. The intermediate build measured 145 and 120 ms on warm
passes. The final build retains two rows and removes the landscape image
shell shadow and border transition. Computed styles confirmed distinct
focus and rest borders and the 180 ms artwork opacity transition.

Movies used six DOWN and six UP inputs at 480 ms intervals per pass.
Times are in ms. The two Normal repeats bracketed the other modes.

| Pass | Phase 32 median | Phase 34 median | Phase 34 maximum |
| --- | ---: | ---: | ---: |
| First Normal | 172 | 49 | 316 |
| Warm Normal | 132 | 49 | 72 |
| Performance | 38 | 42 | 61 |
| Performance+ | 26 | 26 | 34 |
| Final Normal | 137 | 42 | 86 |

All 60 Movies inputs moved focus. The largest delays still occurred on the
first pass. In Anime Shows, 16 DOWN and 16 UP inputs at 430 ms intervals
reached index 48 and returned to 0 on both passes. The medians were 63
and 59 ms. Favorites reached index 4 and returned to 0. Search reached
index 24 and returned to 0. These synthetic tests do not verify physical
wheel input, visible image continuity or Classic theme presentation.

## Phase 35: panel mounting and first artwork

The final develop IPK SHA-256 was
`79d02b2a2bc6c09edb564a8cd0bcee696773e0dbb3269528121045fddacae8be`.
The installed entry point, main bundle and drawing worker matched the package.
The comparison used TestUser on the same TV with Elegant, Normal mode and
diagnostics enabled. The inspector dispatched focus, keys and clicks. Times
are medians in ms for three visits per build, not physical remote latency.

| Target | Phase 34 | Phase 35 |
| --- | ---: | ---: |
| Spirited Away subtitle control mounted | 573 | 387 |
| Back to first Home row | 511 | 298 |
| Favorites first card | 583 | 497 |
| Favorites first poster ready | 650 | 512 |
| Home first card image ready after toolbar return | 567 | 438 |

Artwork tests alternated Favorites and Home separately. The probe checked
`complete` and `naturalWidth` on the first card. These times include panel
work and do not measure display paint or a cold image cache. The first Home
return on the old build also refreshed data. The two returns without API
requests took 511 and 498 ms before, and 292 and 298 ms after.

Home mounted 303 elements instead of 687 on first-row return. The completed
page had 537 elements. Back restored the last row card within one pixel.
Favorites mounted 241 elements instead of 412. Inspecting two cards confirmed
that focus and pointer entry each mounted the correct pair of actions.
All eight directional inputs moved focus. The test did not change user data.

The previous build could restore Cast after saving a 2 px overview offset.
The final build focused Audio on all three visits at 860, 668 and 688 ms.
Eight cast cards mounted initially and all 30 became available after reveal.
Moving to cast index 9 and reopening Details restored the cast section with
all 30 cards mounted. Mount timings are not focus timings.

Movies retained all 24 focus changes and requested offsets 0 and 30 only.
First and repeat medians were 64 and 54 ms, versus 49 and 49 in Phase 34.
The first maximum remained high at 280 ms. The two passes do not establish
a scrolling improvement. Repeat with controlled image cache and TV load.

## Phase 36: Settings, Search and Library

TestUser used Elegant and Normal mode on the same TV. The installed develop
IPK SHA-256 was `8b36980d55c29c333e54981c1c16e94b293fe68f13016e3a5900cd053708020d`.
The installed main bundle, worker and entry point matched the package.
Times are inspector measurements in ms, not physical remote latency.

| Settings repeat visit | Previous first / complete | New first / complete |
| --- | ---: | ---: |
| Playback | 210 / 210 | 91 / 289 |
| Diagnostics | 296 / 297 | 151 / 367 |
| Subtitles | 289 / 290 | 145 / 355 |

Each build cycled through the tabs twice. The table shows the second cycle.
The first section appeared sooner, but the second commit increased total time.
Rapid changes ended on Playback with all 11 rows. LEFT from help and RIGHT
back to help returned focus to the same button.

| Search, median of three | Previous | New |
| --- | ---: | ---: |
| `star`, response to grid / input to grid | 226 / 785 | 276 / 836 |
| `star w`, response to grid / input to grid | 287 / 784 | 194 / 734 |

In a separate instrumented pass, URL width assignments for the replacement
fell from 70 to 11. Device-info parses fell from 56 and 70 to one per query.
These counts do not measure downloads. The larger initial query still mounted
18 cards. Focus moved from 0 to 24 and back in steps of six.

Movies used six DOWN and six UP inputs at 480 ms intervals. First-pass
median / maximum time to the second animation frame changed from 61 / 271
to 48 / 209. Repeat values changed from 41 / 65 to 44 / 79. Both new passes
retained all 12 focus changes. The first requested offsets 0 and 30 once each.
URL width assignments fell from 290 to 110 and device-info parses from 297
to 15 on a separate route. At index 18 the app built nine URLs instead of 153.

The append request ended at 2489 ms. A frame gap from 2789 to 3052 ms
overlapped the reversal at 2882 ms. The longest reported main-thread task
was 56 ms. Reversing at index 12 without an append took 45 ms. These runs
do not establish the cause. The earlier reversal also changed the artwork
and distance. Compare identical rows with and without an append next.
Details Back restored the same movie at index 33. A separate synthetic
Escape run ended on Home. Verify physical Back independently.

## Phase 37: isolate page append and tab costs

The Phase 36 build ran under TestUser on the same TV. The inspector used
the same six DOWN and six UP inputs at 480 ms intervals. Times are in ms.
No application code or persistent settings changed during the probes.

| Movies pass | Reversal at index 15 | Largest input delay | Index at peak |
| --- | ---: | ---: | ---: |
| First append, two visits | 219, 194 | 219, 194 | 15 |
| Same rows after append | 44, 61 | 61, 62 | 15 on the second visit |
| Hold offset 30 response for 600 | 87 | 202 | 12 |
| Hold offset 30 response for 1150 | 72 | 283 | 9 |

Both first requests took 45 ms. The delay probe held the completed fetch
response before delivery to the app. Moving delivery moved the stall.
Every pass retained all 12 focus changes. In a separate hidden, visible,
hidden comparison, reversal took 110, 188 and 138 ms. Hidden images still
loaded. Both hidden passes had frame gaps above 200 ms. The timeline showed
GPU work, image decode and garbage collection near the append. The tasks
can overlap. The trace does not identify a single cause. Compare grid
updates and App panel-cache updates separately before changing renderers.

Search mounted 18 cards for `star`. The first long tasks after the response
took 180 and 171 ms. Grid detection took 195 ms on both visits. The three
`star w` cards had first tasks of 65 and 62 ms, but grid detection took
197 and 221 ms. Measure frame delivery separately from scripting.

| Repeat tab | First section | Complete | Second long task | First rows retained |
| --- | ---: | ---: | ---: | ---: |
| Playback | 92 | 234 | 120 | 6 of 6 |
| Diagnostics | 135 | 343 | 188 | 11 of 11 |
| Subtitles | 136 | 418 | 259 | 7 of 7 |

All first-section row nodes survived the second commit. Node retention
does not rule out React updates or scroller measurement.

### Back from an appended movie

At Movies index 33, the Details Back button and a synthetic webOS 461
keydown each restored the same card. With a 175 ms interval the card had
focus before keyup, then Home appeared after keyup. The same transition
occurred with immediate release. App handles keydown and Sandstone Panels
can dispatch cancellation on keyup. Verify a physical press separately.

## Phase 38: Back, Library, Search and Settings

The develop IPK SHA-256 was
`b35fb4eb5846a45527f20d0e2efeb53c288c204ee850f5d8e3a35585df694364`.
The installed main bundle, entry point and drawing worker matched the package.
TestUser used the same TV and inspector routes as Phase 37. Times are in ms.

The 461 keydown restored Movies index 33. After a 175 ms hold, keyup
left focus on the same movie instead of navigating to Home. A complete
press in Playback help closed only the popup and restored help focus.
The inspector did not verify physical remote input.

| Movies: input to second animation frame | Phase 37 | Phase 38 |
| --- | ---: | ---: |
| First reversal, index 15 | 219, 194 | 63, 73 |
| Repeat reversal, index 15 | 44, 61 | 72, 43 |
| Index 12 with 600 ms response hold | 202 | 36 |
| Index 9 with 1150 ms response hold | 283 | 54 |

Library now saves restoration snapshots without requesting an App render.
All 48 inputs changed focus on the two first and two repeat passes.
Only first passes requested a page. The first-pass maxima were 83 and 101.
Frame gaps remain: the 600 ms hold produced a 196 ms gap between inputs.
These results support an improvement at append, not a general FPS increase.

Search initially mounted 12 rather than 18 cards for `star`. Focus enabled
one extra row. Navigation reached index 24 and returned to 0. Response to
grid took 234, 168, 167 and 232 versus 195 and 195. The smaller replacement
`star w` took 61, 68, 158 and 185 versus 197 and 221. Fewer initial cards
did not establish a faster large-query mount.

On repeat visits, the first Playback, Diagnostics and Subtitles controls
appeared at 107, 142 and 147. Playback's last row was visible and both
sections mounted by 307. Diagnostics and Subtitles retained only 11 and 7
rows during the 750 ms observation window. DOWN reached the second section
on all three tabs without skipping rows. A separate Diagnostics scroll
without moving focus increased scroll height from 2055 to 3852 px. The
second section can mount sooner if the previous scroll position exposes it.

## Dense subtitle follow-up

With English ASS enabled in The Apothecary Diaries S01E12, UI frame gaps reached
1443 ms at 15.016-20.434 seconds and 1235 ms at 45.049-50.470 seconds.
The longest main-thread tasks were 957 and 824 ms. Later samples at 93.699-98.316
and 110.396-115.013 seconds peaked at 46 and 34 ms between frames.
These are observed playback windows, not requested seek positions.

### Lightweight ASS comparison

Use the first English ASS track and Japanese audio on static DirectPlay. Hide
debug and mute the video element. Start playback from the beginning. Sample
5.4 seconds at each offset below. Seek to 90 seconds before the last two samples.
The table gives maximum UI frame intervals in milliseconds, not video frame times.

| Start (s) | Previous Off | Previous ASS | Candidate Off | Candidate ASS |
| --- | ---: | ---: | ---: | ---: |
| 15 | 38 | 1555 | 26 | 543 |
| 45 | 54 | 978 | 43 | 1183 |
| 95 | 25 | 37 | 25 | 39 |
| 110 | 25 | 37 | 26 | 33 |

Neither Off run had long tasks. The stalls occurred with dense ASS drawings
on the same transport, not during the Off playback or seek controls.

The longest tasks in the two bursts changed from 929 and 529 ms to 355 and
694 ms. Neither later window had long tasks. A separate candidate repeat with
seeks to 11 and 41 seconds produced gaps of 1212 and 925 ms and tasks of 673
and 523 ms. These samples do not establish a consistent timing improvement.

Measure node identity separately. The previous live sample retained 1 of 143
matching drawings in the first burst. The candidate live observer caught only
one populated sample in each burst. With playback paused, step from 16.45 to
16.75 seconds and from 46.45 to 46.75 seconds in 100 ms increments. Compare
the SVG node for each normalized drawing present in consecutive samples.
The candidate retained 1191 of 1191 and 207 of 207 matches, with peaks of
580 and 625 drawings. These are repeated comparisons, not unique drawing counts.

### Canvas 2D follow-up

The pre-Canvas paused seeks into the two bursts accumulated 1205 and 1425 ms
of script time, 575 and 541 ms of style recalculation, and 69 and 78 ms of
layout. Updates still incurred 575 and 660 ms of style recalculation. These are
browser counters for seek windows, not exclusive renderer times. The isolated
geometry replay favored a retained canvas over one SVG with individual paths.
A new 4K surface cost 339-370 ms on the first frame. The integrated version
limits the backing size to 1920 x 1080 (about 7.9 MiB per RGBA buffer, not
a measurement of GPU memory).

Use the same playback sequence as above. The first run used Elegant with Normal
performance mode. All timings below are milliseconds.

| Start (s) | Max ASS gap | Longest task | Median UI interval | Max Off gap |
| --- | ---: | ---: | ---: | ---: |
| 15 | 330 | 230 | 17 | 38 |
| 45 | 280 | 196 | 17 | 34 |
| 95 | 31 | None | 17 | 25 |
| 110 | 32 | None | 17 | 24 |

A separate warm run with seeks to 11 and 41 seconds produced gaps of 250 and
339 ms and longest tasks of 171 and 244 ms. The two effects improved compared
with SVG but did not consistently meet the latency targets. The UI median
includes frames without drawing updates. It is not the subtitle animation rate.

Paused seeks at 16.55 and 46.75 seconds retained all 580 and 625 drawings on
one surface. At 16.45 seconds the 31 drawings used SVG. Pixel readback confirmed
nonempty canvas output in both bursts and zero nontransparent pixels at 19 and
49 seconds. The surface and counts survived temporary Classic and Elegant CSS
attribute changes in all three performance modes. These probes do not verify
visual parity, full settings profiles, or sustained memory usage.
Switching from Off to the first ASS track while paused rendered all 580 shapes
at 16.55 seconds. Switching Off and leaving playback each detached the prior
surface and reset its width to zero. Re-enabling the track restored the batch.

### Popup teardown and duplicate paints

On the original Canvas build, invoking Play 30 ms after opening the Details
subtitle picker left Spotlight paused by an unmounted popup. The same sequence
with WA-012 left Spotlight active. Synthetic RIGHT and LEFT moved focus from
Play to Next Episode and back. Selecting ASS and then starting immediately
also left Spotlight active. Check physical remote and pointer transitions separately.

Count Canvas clears separately from the timing run. Paused seeks to 16.55,
16.65, 46.75 and 46.85 seconds previously painted 2, 1, 2 and 2 times. With
the cue count derived from the current sample, each seek painted once. The
four batches contained 580, 580, 625 and 625 drawings.

| Start (s) | Max ASS gap (ms) | Longest task (ms) | Max Off gap (ms) |
| --- | ---: | ---: | ---: |
| 15 | 339 | 261 | 32 |
| 45 | 310 | 212 | 30 |
| 95 | 27 | None | 25 |
| 110 | 32 | None | 26 |

The warm repeat with seeks to 11 and 41 seconds produced gaps of 294 and
257 ms and tasks of 257 and 150 ms. Eliminating duplicate paints did not
consistently improve worst-case latency. The media update cadence did not change.

### Numeric ASS evaluation

Use the same episode, first English ASS track, Japanese audio and static DirectPlay.
The isolated probe evaluated the normalized 8663-event timeline on the TV. The
table shows median times in ms for seven iterations after a warmup. These are
utility timings, not browser frame intervals or GPU presentation times.

| Position | Cue evaluation before | Cue evaluation after | Canvas submission before | Canvas submission after |
| --- | ---: | ---: | ---: | ---: |
| 16.55 | 61.4 | 17.6 | 15.3 | 13.6 |
| 46.75 | 55.2 | 12.7 | 14.8 | 14.2 |

The candidate reused compiled ASS operations. The timeline index took about 6 ms
to build in this probe. A separate motion plan per event cost 173 ms and was
not retained. Numeric and full-style batch inputs matched for all 7030 sampled
particles across 14 populated frames. This does not establish pixel parity.

The installed develop build produced these results in 5.4-second playback
windows. Each row represents one window. The warm repeat used seeks to 11 and
41 seconds. The Off run had no long tasks.

| Start (s) | Max ASS gap (ms) | Longest task (ms) | Max Off gap (ms) |
| --- | ---: | ---: | ---: |
| 15 | 358 | 237 | 27 |
| 45 | 227 | 116 | 47 |
| 95 | 30 | None | 26 |
| 110 | 38 | None | 25 |
| 15 warm | 212 | 121 | Not measured |
| 45 warm | 209 | 122 | Not measured |

Separate paused probes at 16.55, 16.65, 46.75 and 46.85 seconds each produced
one Canvas paint. All 580, 580, 625 and 625 drawings used numeric motion.
The first burst still exceeded both latency targets. Both warm bursts met
the targets in this run. Frame callback gaps do not measure subtitle animation
frequency. The player still samples the same media clock.

### Lightweight animation sampling

On the Phase 8 build, the TV exposed `requestVideoFrameCallback` but did not
deliver a callback in three 5.4-second windows (15, 45 and 110 seconds).
Sampling `currentTime` on each animation frame yielded only 26 or 27 changes
per window. The median positive step was 201 ms. Reading more often did not
give the overlay a more precise clock on this DirectPlay source.

Phase 9 permits one overlay estimate 100 ms after an advancing coarse sample.
A callback that reaches 145 ms must drop the estimate. The player does not
change the media clock or advance the next sample from the estimate.

Measure Canvas paints separately from frame gaps. Seek two seconds before
each window and record paint time, native media time and drawing count at
each clear. On Phase 8, the two bursts had four and three nonempty paints.
On Phase 9, three of six burst probes showed one extra nonempty paint at
the same native time as the preceding paint. The other three did not.
The first probe had only 18 native updates. The four repeat probes had
26 or 27 updates and two of those probes showed an extra paint. Tick
alignment and rendering cost vary. Do not infer a fixed animation rate.

| Start (s) | Max ASS gap (ms) | Longest task (ms) | Tasks over 50 ms | Max Off gap (ms) |
| --- | ---: | ---: | ---: | ---: |
| 15 | 313 | 216 | 6 | 72 |
| 45 | 179 | 100 | 6 | 34 |
| 95 | 35 | None | 0 | 41 |
| 110 | 38 | None | 0 | 24 |
| 15 warm | 201 | 121 | 6 | Not measured |
| 45 warm | 208 | 114 | 8 | Not measured |

The first burst still missed both targets. Both warm runs met the targets,
but the long task counts increased from 5 and 6 to 6 and 8. The four paused
seeks retained the previous drawing counts and one paint per seek.
The Off run had no long tasks.

### Canvas submission and lyric layers

On Phase 9, a warm probe measured 16 to 23 ms from a Canvas clear to the
following microtask for batches of 580 to 625 drawings. The path cache had
no misses. Five detached 1920 x 1080 Canvas trials took 0.3 to 1.5 ms for
setup, at most 0.1 ms for the sampled path, and 0.5 to 21.7 ms for the first
clear and fill. These measurements do not measure GPU presentation. They
did not justify allocating another surface or prewarming paths.

The CPU profile also showed React style updates and garbage collection.
The two bursts combine drawings with four lyric cues containing 66 and
71 runs. Phase 10 reuses unchanged lyric lines and shares style preparation
across the effects and content layers. The Canvas painter composes one
matrix per particle and skips consecutive identical alpha and fill writes.

For batches of exactly 580 or 625 drawings, the median from clear to the
following microtask was 20.5 ms on Phase 9 (six samples) and 16 ms on Phase
10 (seven samples). The four paused probes retained 580, 580, 625 and 625
drawings with one paint per seek.

For the input probe, focus Play and alternate RIGHT and LEFT four times
at 215 ms intervals near 16.5, 46.7 and 110 seconds. Repeat twice. Measure
from the scheduled dispatch time to the next animation frame. Include
timer delay but not physical remote latency or display presentation.
All presses changed focus. Across 16 particle-scene presses per build,
the median changed from 123 to 106.5 ms and the maximum changed from 329
to 323 ms. Three presses per build exceeded 200 ms. The small sample and
varying particle timing do not establish a consistent input improvement.

| Start (s) | Max ASS gap (ms) | Longest task (ms) | Max Off gap (ms) |
| --- | ---: | ---: | ---: |
| 15 | 456 | 150 | 30 |
| 45 | 187 | 104 | 33 |
| 95 | 32 | None | 24 |
| 110 | 33 | None | 25 |
| 15 warm | 210 | 116 | Not measured |
| 45 warm | 144 | 71 | Not measured |
| 15 after app reload | 266 | 192 | Not measured |

Both first-playback probes exceeded the 250 ms gap target. The longest
individual task does not account for the entire gap. Both warm repeats met
the gap and task targets. No Off window recorded a long task.

### Isolated drawing frames

Phase 11 passes ordered event references to the Lightweight overlay. For a
compatible fixed-position layer, the Canvas layout effect evaluates numeric
motion and opacity during painting. React still owns the surface, and the
paint still runs on the main thread. The change does not add a worker,
a new clock, or a new renderer.

For the paused probe, seek to 16.55, 16.65, 46.75 and 46.85 seconds twice.
Allow 1850 ms after each seek. Record the interval from the captured native
time update to the Canvas clear, then from clear to the next microtask.
Compare the sum for each sample because motion evaluation changed phases.
These measurements include scheduling delay but not display presentation.

| Median interval (ms) | Phase 10 | Phase 11 |
| --- | ---: | ---: |
| Native update to clear | 101 | 73.5 |
| Clear to microtask | 20.5 | 52 |
| Combined per seek | 121 | 124.5 |

The total did not improve in this sample. In a separate check, the Canvas
received 580, 580, 625 and 625 raw events. No individual positioned drawing
went through React. Four region lyrics remained separate at 46.85 seconds.

Repeat the Phase 10 input probe twice per build in the same TV session.
The median scheduled-key-to-frame delay across 16 particle-scene presses
changed from 149 to 83 ms. The maximum changed from 420 to 180 ms. Six
presses exceeded 200 ms before isolation and none did afterward. All
completed presses moved focus. The earlier Phase 10 baseline differed,
so the result does not guarantee a consistent improvement.

| Start (s) | Max ASS gap (ms) | Longest task (ms) | Max Off gap (ms) |
| --- | ---: | ---: | ---: |
| 15 | 621 | 328 | 38 |
| 45 | 180 | 89 | 32 |
| 95 | 31 | None | 26 |
| 110 | 32 | None | 42 |
| 15 warm | 164 | 82 | Not measured |
| 45 warm | 175 | 91 | Not measured |
| 15 after reload with SVG insertion observer | 192 | 119 | Not measured |
| 15 after reload without observer | 183 | 108 | Not measured |

No Off window recorded a long task. The first burst after installation
exceeded both latency targets. The SVG observer detected no inserted SVG
descendants on the first reload. It did not cover the initial slow burst,
so the cause of the 621 ms gap remains unknown.

### Shared lyric styles and worker Canvas

The Phase 12 probe replayed the same geometry on temporary surfaces on the TV.
While video decoded, main-thread Canvas submission took a median 26.2 ms.
Worker Canvas dispatch took 0.3 ms and the median round trip was 24.6 ms.
The WebGL2 sprite prototype was faster but changed total alpha by 3.6 to
16.6 percent. These measurements do not include display presentation.

On the combined Phase 13 and 14 build, 128 of 130 lyric spans used shared
rules at 16.75 seconds. A signature of span bounds and computed styles
matched the inline reference. This check does not establish pixel parity.

For each paired probe, seek from 16.42 seconds four times per target.
Measure from the native time update to the first animation frame after the
specified marker. Do not equate lyric insertion with worker presentation.

| Target and marker | Phase 12 median (ms) | Combined median (ms) |
| --- | ---: | ---: |
| 17.25 lyrics only, span insertion | 210.5 | 143.5 |
| 16.75 lyrics and particles, span insertion | 286.5 | 112 |
| 16.55 particles only, visible Canvas paint | 138 | 111.5 |
| 16.75 lyrics and particles, visible Canvas paint | 301 | 149.5 |

A simulated worker error at 16.55 seconds restored 580 drawings on the main
thread while the video remained paused. With fallback active, the median
after span insertion was 143.5 ms at 17.25 seconds and 164 ms at 16.75 seconds.
In the normal worker path the four paused reference frames retained 580,
580, 625 and 625 drawings.

Across two directional-input runs, all 16 particle-scene presses moved
focus. The median scheduled-key-to-frame delay was 44 ms and the maximum
was 124 ms, compared with 83 ms and 180 ms on Phase 11. These are small
synthetic samples, not physical remote-to-screen latency measurements.

The combined build produced the following results during continuous playback.
The Off control used the same DirectPlay source in a separate run.

| Start (s) | Max ASS gap (ms) | Longest ASS task (ms) | Max Off gap (ms) |
| --- | ---: | ---: | ---: |
| 15 | 553 | 427 | 48 |
| 45 | 98 | 79 | 28 |
| 95 | 34 | None | 25 |
| 110 | 33 | None | 23 |
| 15 warm | 98 | 75 | Not measured |
| 45 warm | 143 | 84 | Not measured |
| 15 after reload | 141 | 78 | Not measured |

No Off window recorded a long task. The first burst after installation
exceeded both targets. Its longest task increased from 328 to 427 ms
relative to Phase 11. The warm and reload runs met both targets.
The measurements do not identify the cause of the first stall.

### Worker scheduling and preparation

Phase 15 found that the previous queue could discard every completed frame
during forward playback. Two fresh Player runs presented two and zero bitmaps
respectively. A separate trace showed three requests but only one presentation.

Phases 16 and 17 retain one active request and replace only the waiting sample.
The worker prepares paths in document chunks and exercises the painter once
before the first visible frame. The following DirectPlay measurements use the
same episode and English ASS track. The first bitmap delay starts at the first
worker frame request. A presentation is a draw to the visible canvas, not a
measurement of physical display latency.

| Window | Presented / requested | First bitmap (ms) | Max gap (ms) | Longest task (ms) |
| --- | ---: | ---: | ---: | ---: |
| First measured seek after Continue, 15 s | 0 / 3 | None | 346 | 206 |
| Fresh Player A, 15 s | 3 / 3 | 109 | 143 | 139 |
| Replay A, 15 s | 5 / 6 | 31 | 80 | 72 |
| Fresh Player B, 15 s | 3 / 3 | 44 | 157 | 119 |
| Replay B, 15 s | 5 / 5 | 19 | 87 | 85 |
| Replay B, 45 s | 5 / 7 | 25 | 228 | 125 |

Both fresh starts met the latency targets. The first measured seek did not.
Its first worker reply arrived after 602 ms. The layer cleared before the
last reply. The fresh starts followed that seek and do not establish cold
installation performance. Exclude the earlier Continue attempt because the
source changed. Do not treat all rejected frames as defects: a bitmap with
expired drawings must not replace the current layer.

### Styled lyric layout

Phase 18 reuses the line layers when movement does not change run sizing.
The run selectors now apply shadow and outline expressions directly instead
of computing both custom properties on every span.

For each build, trace six paused DirectPlay seeks from 5 s to 17.25 s with
the worker active. Start the timer at the seek request. Sample the DOM on
animation frames until all 130 spans appear. Sum main-thread
`UpdateLayoutTree` durations for the first 700 ms of each seek.
These measurements include seek latency and do not measure screen presentation.

| Median (ms) | Phase 17 | Phase 18 |
| --- | ---: | ---: |
| Style updates | 39 | 20.5 |
| First sample with 130 spans | 238.5 | 198 |
| Following animation frame | 313 | 245.5 |

Span bounds and computed font, color, stroke, shadow, opacity, transform,
spacing and background signatures matched at 16.75, 17.25 and 98 s.
This comparison does not establish pixel parity.

| Phase 18 DirectPlay window | Worker presentations / requests | Max gap (ms) | Longest task (ms) |
| --- | ---: | ---: | ---: |
| First play after installation, 15 s | 0 / 1 | 444 | 249 |
| Reopened Player, 15 s | 2 / 3 | 124 | 138 |
| Replay, 15 s | 4 / 5 | 139 | 65 |
| Replay, 45 s | 6 / 6 | 64 | 62 |

The cold run switched to main-thread Canvas before the burst ended.
Exclude that fallback session from the worker-active comparison. The first
play did not require a seek, so the remaining stall is not specific to Continue.

### Bitmap warm-up and recovery

Phase 20 compared three application relaunches and three replays with the
Phase 19 DirectPlay probe. Keep the inspector attached for both builds.
Measure the first requested bitmap transfer separately from the delay to
the first visible canvas update. The queue may discard the first request
when the drawing layer changes. These small samples use different particle
counts at the first video tick. They do not establish a causal speedup.

| Phase 20 window | First transfer (ms) | First presentation (ms) | Presented / requested | Max gap (ms) | Longest task (ms) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Relaunch A | 122 | 243 | 3 / 4 | 188 | 91 |
| Replay A | 11 | 41 | 7 / 7 | 102 | 91 |
| Relaunch B | 121 | 569 | 2 / 3 | 185 | 146 |
| Replay B | 18 | 148 | 6 / 6 | 75 | 69 |
| Relaunch C | 112 | 516 | 2 / 4 | 206 | 113 |
| Replay C | 30 | 70 | 5 / 6 | 53 | None |

The median first transfer on relaunch fell from 205 to 121 ms. The median
delay to first presentation increased from 380 to 516 ms. All six windows
met the UI latency targets. The separate first DirectPlay seek after Continue
recorded a 243 ms gap and a 163 ms task. Exclude the earlier server retry.
These results do not verify uninterrupted playback from a clean installation.

In the controlled timeout test, the reply arrived at 92 ms. The probe held
the reply until 952 ms. The queue closed the obsolete bitmap and kept the
local painter active through the next drawing scene. The replacement worker
prepared 8,342 events in 1,985 ms after the idle interval. The next 580-drawing
frame reached the canvas. No natural timeout occurred in the paired runs.
