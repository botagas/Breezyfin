# Home and Library navigation

## Current defaults

The Enact app uses the [Library profile](../HELPERS.md#getlibrarygridprofile)
and [Home toolbar](../HELPERS.md#usehometoolbarmotion) in ordinary builds.
Neither requires a build flag or a new saved preference. The app does not
change its playback path or include a standalone renderer.

On Home, [cinematic cards](#phase-67-home-poster-backing) paint the
background separately from the border. This rule does not depend on the
Library profile. Regular MediaRow cards keep their original background.

| Runtime | Library behavior |
| --- | --- |
| Earlier or unknown webOS or Chromium version, or non-TV browser | Original grid navigation, surfaces and mode-based window |
| webOS 25 or newer and Chromium 120 or newer | Enact destination tracking for rapid separate presses, static toolbar and controls, instant poster reveal |
| Same engine and a numeric `navigator.deviceMemory` of at least 2 | Also use a two-row overhang and request layers for active images |

The memory value is a coarse bucket, not free memory. Lower or unknown
values keep the mode-based window without hints. The tested grid shows
three columns. Do not hardcode a card count. Use the
[current validation procedure](../CHECKS.md) and the [physical checks](#phase-63-physical-input).

## Historical switches

Phases 53 through 62 below describe the test builds at the time of each
measurement, not the current release procedure. The flags below no longer
control the app. The [Phase 64 decision](#phase-64-consolidation) supersedes
the interim recommendations.

| Build flag | Scope |
| --- | --- |
| `REACT_APP_LIBRARY_DESTINATION=1` | Library only. Advance a single requested destination for rapid, separate vertical presses. |
| `REACT_APP_BROWSE_MOTION_GLASS=1` | Home and Library. Use static theme surfaces during scrolling. Keep only the outer rounded clip on resting Library cards during motion. |
| `REACT_APP_LIBRARY_BALANCED_WINDOW=1` | Library only. Set the Enact overhang to two in all modes so the grid can keep a preceding row. |
| `REACT_APP_LIBRARY_INSTANT_POSTERS=1` | Library only. Remove the image transition. Keep the loading hint and fallback chain. |
| `REACT_APP_LIBRARY_STATIC_GLASS=1` | Library only. Keep the cheaper toolbar, controls and resting-card clip at rest and in motion. Disable the Library motion timer. Home still follows the motion switch. |
| `REACT_APP_LIBRARY_IMAGE_LAYERS=1` | Library only. Hint that the browser can composite each mounted landscape image separately. Do not promote the card or the image wrapper. |

The original combined build enabled the first two switches and held
`REACT_APP_LIBRARY_DECODE_HINTS` constant. Build one package at a time
because `pack-p` replaces `dist/`. Verify the installed script against
the script in the IPK.

## Procedure

1. Use the same TestUser server and TV. Confirm the foreground app, account,
   theme, performance mode, grid overhang and absence of playback. Dismiss
   the TV and app screensavers before the run. Wait for focus restoration.
   Stop on session loss or if the operator takes over.
   If the inspector changes a mode without saving it, send the settings
   event after the panel mounts. New controls read saved settings on mount.
   Verify the grid window and root attributes. Restore the saved settings
   in a `finally` block and confirm that storage did not change.
2. Use the [input helpers](../scripts/benchmarks/measure.mjs) through the
   inspector. Pass `domControl({active, key})` as `control`. For Home, add
   `row: 'Continue Watching'`. The `active` predicate must verify TestUser,
   window focus, the current panel and absence of playback. The `key`
   callback must send a bubbling, cancelable keydown and keyup pair to the
   focused card. Start on card zero. Do not persist the helpers in the app.
3. Use `measure` for eight Right and eight Left presses on Continue Watching
   at 330 ms, then 12 Down and 12 Up on Movies at 480 ms. Report the first
   and repeat passes separately. Sample renderer proportional set size (PSS)
   every three seconds over the same Library route.
4. Use `burst` for 16 separate Down pairs at 240, 160 and 100 ms. Use
   the three-column Movies layout. Check index 48 after the last interval
   and a 950 ms settling period. Do not wait for each focus before sending
   another press. Test held input separately: send one Down keydown, then
   15 keydowns with `repeat: true`. Send one keyup even if the run stops.
   Sandstone filters repeats. Do not count those as lost separate presses.
5. Test a reversal, a page append, interrupted focus, OK, pointer takeover
   and Back. Check the computed toolbar filters and Library controls during
   and after scrolling. A wake key must dismiss the app screensaver without
   navigating. The next press must move focus.

Frame gaps are intervals between animation callbacks, not display timings.
Focus means the active card, not the requested destination. A loaded DOM
image does not prove that the correct pixels reached the screen.
`viewport` samples card and poster intersections separately from timing.
`settledClipped` counts missing, empty or partly clipped target cards at
the turn and after the return. `settledNotReady` counts those two positions
without a complete image for the assigned source. Neither counter uses
the state of a neighboring card.
`atRelease` records focus after the last key handler returns.
`focusAfterRelease` and `readyAfterRelease` measure the first observation
of the expected final index and its loaded image after that point. A null
value means the observer did not see the condition. `finalReady` describes
the last focused card, which can differ from the requested card.

## Phases 53 to 55: TV comparison

The webOS 25 TV ran Chromium 120, Elegant, Normal mode and two overhang
rows. The inspector sent key pairs to Breezyfin 0.2.3 under TestUser.
All builds used Library decode hints. The runs did not clear the HTTP
cache. The test did not use a physical remote.

The control IPK SHA-256 was
`565df31cc80f77750d7dcae69f06fe9c3ee8ddeb5846115b27e3083252547b1e`.
The combined IPK before the mount guard had SHA-256
`7673843931927acff1f8eb62868f814e7f95dedcb8e1b634781978c959d26b46`.
The installed combined IPK with the guard has SHA-256
`4a414dac1e8f3ec6b0a64ade63211457bfce86a90b0b6fed258579b9394783af`.
The installed main scripts matched the packaged scripts.

### Isolated trials

Four separate Down presses reached the same card before the next row
mounted. Sandstone moved one row. The first destination-only build reached
row 16 at all three burst speeds. Its warm Movies frame gap p95 remained
113 ms. The glass-only trial reached rows 13, 10 and 7 at 240, 160 and
100 ms. Its two Movies passes measured 36 and 34 ms frame gap p95.
Reducing blur did not fix the missed input.

The first glass trial restored blur between consecutive Home presses.
The revised 580 ms delay kept the three measured Library blurs off
through each scroll and restored them after motion. No global card
layer hints or changes to playback were necessary.

The first combined build reached row 16 but took up to 959 ms after
release to focus the last card. Continuing instant moves after the first
overlap shortened the delay. That version still missed intermediate
deadlines on steps 5 and 6 of the strict 240 ms route. The revised hook
can start instant moves once the grid confirms the stride and the user
has released the previous key. Pointer takeover also needed to replace
Sandstone's pending focus, not only the hook's target.
See [WA-015](../WORKAROUNDS.md#wa-015-overlapping-library-key-presses).

On the revised hook, a temporary style trial at 240 ms measured 94, 58,
59 and 115 ms frame gap p95 in the order double clip, single, single,
double. Both cases measured 29 ms on a separate pair at 480 ms. The
final motion style reuses the single rounded clip from Performance mode
only while browsing. Focus and hover retain both radii.

### Matched runs

Each pair shows the first pass and the repeat, in ms except for counts.
The combined rows use one rounded clip. The guarded rows also defer
requests for unmounted cards by one frame in Library.
All 16 Home and 24 Movies moves per pass reached the expected card.
All selected images were loaded by the second animation callback.

| Route | Frame gap p95 | Focus p95 | Second callback p95 | Gaps over 100 ms |
| --- | ---: | ---: | ---: | ---: |
| Home control | 67 / 52 | 37 / 12 | 62 / 34 | 0 / 1 |
| Home combined | 54 / 45 | 19 / 11 | 45 / 42 | 0 / 0 |
| Home guarded | 47 / 38 | 17 / 9 | 37 / 40 | 0 / 0 |
| Movies control | 118 / 123 | 14 / 12 | 69 / 74 | 20 / 20 |
| Movies combined | 32 / 35 | 13 / 15 | 35 / 40 | 1 / 5 |
| Movies guarded | 35 / 28 | 14 / 10 | 34 / 35 | 1 / 1 |

The maximum Movies gap was 156 ms on the control, 239 ms on the combined
build and 159 ms with the guard. Fewer long gaps do not imply a lower
worst case. Home does not use the guard. Differences between the two Home
trials show that results can vary between runs.
The median and peak renderer PSS in 25 samples were 58.6 and 64.1 MiB
for the control, 57.8 and 65.2 MiB for the combined build, and 57.3 and
70.2 MiB with the guard. These samples do not establish a memory saving
or a memory cap.

| Down interval | Control row at release / settled | Combined row at release / settled | Combined focus / image after release |
| --- | ---: | ---: | ---: |
| 240 ms | 11 / 12 | 16 / 16 | 1 / 1 ms |
| 160 ms | 8 / 9 | 16 / 16 | 1 / 1 ms |
| 100 ms | 7 / 8 | 16 / 16 | 0 / 0 ms |

The actual median intervals on the combined build were 241, 161 and
101 ms. A rapid move can skip intermediate focus. Reaching the final
row does not mean that each intermediate card received focus. With
one held key, all three builds settled on row six at 160 and 100 ms.
The guarded build also reached row 16 at release and after
settling for each separate-press burst. Its median intervals were 241,
161 and 102 ms. The observer saw focus and a loaded image at the first
sample after release (1 ms) in all three bursts.

### Faster round trips

The strict route checks each step instead of the final destination only.
Run 24 Down and 24 Up presses at 330 ms. Then run 12 Down and 12 Up at
240 ms. Repeat the pair. All variants below used the revised destination
policy and motion glass in Normal mode.

| Route | Frame gap p95 (ms) | Focus p95 (ms) | Second callback p95 (ms) | Gaps over 100 ms |
| --- | ---: | ---: | ---: | ---: |
| Double clip, 330 ms | 63 / 62 | 10 / 11 | 85 / 87 | 5 / 6 |
| Single clip, 330 ms | 48 / 47 | 10 / 10 | 68 / 79 | 2 / 1 |
| Single clip and guard, 330 ms | 47 / 44 | 11 / 11 | 83 / 79 | 2 / 1 |
| Double clip, 240 ms | 110 / 85 | 17 / 16 | 79 / 101 | 12 / 5 |
| Single clip, 240 ms | 54 / 49 | 12 / 12 | 70 / 66 | 1 / 2 |
| Single clip and guard, 240 ms | 59 / 56 | 10 / 12 | 89 / 77 | 1 / 2 |

Each variant completed 144 moves. Every selected image passed the DOM
readiness check by the second callback. In a separate check, resting image
radii changed from 24 px to 0 and back to 24 px. The outer card radius
remained 26.4 px. The focused image radius remained 24 px.

### Unmounted destinations

A second instant scroll can move the viewport beyond all mounted cards
before Sandstone recycles the rows. The guard checks the committed index
and item ID. If the destination is absent, the hook waits one animation
frame before requesting focus. The hook does not wait for image decoding
or retry the move.

For a separate geometry check, use the same session guards and input
dispatcher as [the timing routes](#procedure).

```js
await viewport({control: domControl({active, key}), pace: 100});
```

The helper sends 16 Down and 16 Up presses. It samples card bounds and
image availability on each animation callback. The helper counts
a card if its bounds intersect the grid inset by 12 px at the top and
bottom. `downUnmounted` and `upUnmounted` count requested indices absent at
keydown. `noCard` counts samples with no visible card. `noImage` counts samples
with no ready image in view, including empty samples. A ready image must
be complete, have positive natural width and match its requested source.
`noShown` also requires opacity above 5%. `differentId` checks the current
URL path against the item ID independently. Use Movies with primary artwork.
A fallback image can have a different ID. Geometry reads can affect timings.
Do not mix these samples with the timing runs.

The historical measurements below used positive natural width alone.
At 100 ms per press, four round trips before the guard had no card in
view on 3 of 228 callbacks. Seven round trips with the guard had a card
in view on all 411 callbacks. On four of those callbacks, no visible
image had a positive `naturalWidth`. In the same comparison at 160 and
240 ms, all 111 and 347 samples with the guard had a visible card and
a loaded image.
No loaded visible image had a mismatched item ID. These observations
do not establish whether the TV displayed a blank frame. The guard
did not improve the strict 240 ms timings.

Two additional attempts after a TV wake reached index 45 instead of 48.
The app screensaver can remain active while the TV reports a visible,
focused document. In a separate trace, the wake key dismissed the app
screensaver without reaching the grid. The next key reached the grid once
and moved from 45 to 48. Exclude wake attempts from route results. The
inspector helpers now reject suspended or hidden sessions. Five warm
round trips and three after reopening Movies reached both endpoints.

On the TV, `measure`, `burst` and `viewport` each sent zero keys during
app suspension at index zero. After a separate wake key, the 160 and
100 ms round trips both reached 48 and returned to zero. The first
post-wake run at 160 ms had one sample without a visible card and two
without a loaded image in 107 callbacks. The next run at 100 ms had
neither condition in 65 callbacks. The guard does not prevent every gap.

### Navigation checks

Two sets of 16-row round trips at each speed returned to index zero.
Each set also included 36 Down presses at 160 ms to reach index 108 and
36 Up presses to return to zero. Loaded image paths matched the focused
item IDs at the sampled steps. In 36 samples at three-second intervals,
renderer PSS peaked at 71.0 MiB. The last nine samples ranged from 53.3
to 59.9 MiB. Do not compare this longer route directly with the matched
passes.

A reversal at index 9 reached 6. OK during a pending move did not open
the old card. A simulated pointer event during an overlapping native
scroll retained index 1 at the same vertical position instead of moving
focus to index 12. A complete Back key pair restored the same movie at
index 33. Back from the filter popup kept Library active.

### Decision

Keep the Enact application and its playback path. The destination and
glass changes address different problems. Keep both switches off by
default until physical tests verify the jump feel, pointer accuracy and
glass contrast. Test Classic and Elegant in all performance modes on the
current TV and on webOS 22. These results do not establish parity with
a complete replacement client.

## Phase 56: remaining gaps

On the same webOS 25 TV, the motion treatment cut gaps over 100 ms from
80 to four across four 24-move routes per condition. Switching the rendering
state could still produce a long gap when scrolling started or ended.
Classic retained a separate toolbar blur. A control that disabled only
the poster transition kept the loading hint and reduced the 160 ms route's
frame gap p95 from 116 / 129 ms to 65 / 67 ms.

In the Performance modes, one extra row leaves no preceding row in the
middle of the list. An upward press can require Enact to recycle cards
before the destination can receive focus. The first 9-versus-12-card
comparison also changed the backdrop profile. Do not attribute its full
timing or memory difference to the number of cards.

## Phases 57 to 60: matched Library builds

Use the [develop packaging procedure](../CHECKS.md#release-oriented-checks).
The following build flags are in addition to the develop channel and log
flags. Each row inherits the preceding row. Keep the saved settings and
HTTP cache intact. Verify the installed script against the script extracted
from the IPK. The webOS CLI can minify the script again during packaging.

| Build | Additional flags |
| --- | --- |
| Guarded baseline | `REACT_APP_LIBRARY_DESTINATION=1 REACT_APP_BROWSE_MOTION_GLASS=1 REACT_APP_LIBRARY_DECODE_HINTS=1` |
| Static surfaces and instant posters | `REACT_APP_LIBRARY_STATIC_GLASS=1 REACT_APP_LIBRARY_INSTANT_POSTERS=1` |
| Balanced window | `REACT_APP_LIBRARY_BALANCED_WINDOW=1` |

Use the same Movies route and the TestUser guard from the procedure above.
Do not run the geometry probe in the timing pass. The following example
assumes a focused card at index zero and a three-column grid.

```js
const control = domControl({active, key});
await roundTrip({control, count: 16, pace: 160});
await roundTrip({control, count: 16, pace: 100});
await viewport({control, count: 16, pace: 100});
```

`roundTrip` sends separate key pairs without waiting for focus. It counts
immediate moves on return from the key handler and late moves at the end of
each interval. The turn has a further 650 ms hold. The helper must observe
index 48 before sending Up. Verify `final === 0` after the 1320 ms tail.
Report input gaps and tail gaps separately. A slow handler can stretch the
interval. Compare `actual` as well as requested spacing.

Repeat with Classic and Elegant in each performance mode. Compare mounted
targets, not only endpoints. Record the backdrop profile before each
pass. In Normal, both builds must have the same window. In the two reduced
modes, only the balanced build should add a row.

### Results on webOS 25

The TV ran Chromium 120. All 54 Library timing routes reached the expected
turn and returned to zero. At 480 ms in Elegant Normal, two 24-move routes
per build produced the following animation callback gaps:

| Build | p95 by pass (ms) | Maximum (ms) | Over 100 ms during input / tail |
| --- | --- | ---: | ---: |
| Guarded baseline | 31 / 29 | 155 | 2 / 2 |
| Static surfaces and instant posters | 28 / 26 | 73 | 0 / 0 |
| Balanced window | 28 / 25 | 82 | 0 / 0 |

Two controls on the same balanced package changed one panel attribute at
a time in A-B-B-A order. With static surfaces, instant posters reduced
gaps over 100 ms from 18 to four across two 32-move routes at 160 ms.
With instant posters, the static surface treatment reduced the count from
15 to zero across two 12-move routes at 480 ms. The latter control used
live glass throughout, not the motion timer. The surface attribute also
controls the resting card clip. Do not assign the whole gain to blur.

### Reversals

In Performance, six 32-move routes per condition used four Elegant and
two Classic passes. Both builds used static surfaces and instant posters.
The table counts Up presses out of 96. A late move had not reached the
expected card by the next interval. Gap counts cover both directions.
The tail covers the next 1320 ms. Renderer PSS samples used one-second
intervals. A sample can miss a short peak.

| Pace (ms) | Cards | Immediate Up | Late Up | Gaps over 100 ms, input / tail | Median / peak PSS (MiB) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 160 | 9 | 1 | 1 | 13 / 0 | 61.1 / 67.1 |
| 160 | 12 | 96 | 0 | 25 / 1 | 62.7 / 73.0 |
| 100 | 9 | 0 | 24 | 57 / 8 | 62.6 / 71.4 |
| 100 | 12 | 87 | 1 | 83 / 5 | 62.6 / 73.0 |

On separate 100 ms `roundTrip` runs in both themes and both reduced
modes, the nine-card window had 13 late Up moves out of 64. The
twelve-card window had none. The corresponding gap counts during input
were 45 and 56. Timing varied even between Normal runs with the same
window. The extra row improves target availability, not overall smoothness.

On the balanced build, repeating those four runs with `hold: 0` produced
three late Up moves out of 64. The grid still reached both endpoints.
With the standard hold, longer routes of 36 Down and 36 Up reached index
108 and returned to zero in both themes. In Performance at 160 ms, all
144 moves reached the target by the next interval. At 100 ms across
Performance and Performance+, two of 288 moves were late.

### Artwork and input

The separate geometry probes found a card in view on all 884 callbacks
with the smaller window and all 879 with the balanced window. No sampled
image path identified another item. At 100 ms in Elegant Performance, the
smaller window had no complete current image on 3 of 191 callbacks. Four
had no such image above 5% opacity. The balanced window had neither
condition in 200 callbacks. A repeat with `viewport` still found one
callback out of 78 without a poster above that threshold. Readiness,
opacity and a displayed frame are different observations.

The final probe excluded zero-area elements and checked both axes.
Each theme used 160 ms in Normal and 100 ms in the two reduced modes.
All 755 callbacks had a card and a complete current image intersecting
the grid. Two callbacks had no image above 5% opacity, one in each
theme in Performance. No sampled image path identified another item.

All three `burst` runs reached index 48 by the last release. Held keys
stopped at release. OK during a pending move did not activate the old
card. Back from filters restored the trigger. Test the middle column
with a physical pointer during a pending move. With the hardware cursor
hidden, an inspector mouse event reached that column but Sandstone's
scroll-stop request for the topmost card moved focus left. In a separate
Spotlight test, a visible cursor prevented that request from changing
focus. The simulated event does not verify physical remote behavior.

### Sustained navigation

The balanced build also ran eight round trips of 36 Down and 36 Up
presses at 160 ms in Elegant Normal. All 576 presses reached the
expected card by the end of the interval. Each pass reached index 108
and returned to zero with 12 complete, current images. The renderer
reported 323 DOM nodes, 398 listeners and 291 layout objects after
each route and during idle.

Median active renderer PSS was 67.8 MiB. The highest sample was 76.1
MiB. After 30 seconds idle, PSS fell to 50.5 MiB. The shared portion
fell from 16.3 MiB at the end of navigation to less than 0.1 MiB.
These samples do not measure total GPU memory or rule out a long-term
leak. Normal uses 12 cards with or without the window switch. Use the
matched Performance runs above to estimate the cost of the extra row.

### Home control and decision

On the same package, six Continue Watching routes in Elegant Normal
reached all 96 targets at 330 ms. Callback gap p95 was 70 / 61 ms with
live glass, 43 / 47 ms with the Home motion timer and 44 / 45 ms with
static surfaces throughout. Keep the Home experiment separate. These
runs do not show an advantage for permanent static Home surfaces.

Keep the switches off in default builds. Review instant reveal and static
Library surfaces independently on the physical remote. Check contrast,
focus, the loading hint and the transition from motion to rest. Retain
the balanced window as an experiment until the reduction in late focus
no longer comes with more long callback gaps. Repeat on webOS 22 before
generalizing the results.

## Phase 61: poster painting

These trials used the Enact app on webOS 25 with Chromium 120 and TestUser.
They did not use Canvas, WebGL or the standalone lab. The inspector applied
temporary styles to the Movies grid. It removed each style after the pass.
Use Elegant Performance with static glass, instant posters, decode hints
and destination tracking. Start with the balanced window.

At 160 ms, hiding artwork reduced the animation callback gap p95 from
95 / 71 ms to 52 / 51 ms. Hiding all card children reduced it to 27 ms.
This comparison isolates display work. Hiding content is not a solution.

| Hint target | 100 ms: gaps over 100 ms | 160 ms: gaps over 100 ms |
| --- | ---: | ---: |
| None | 30 | 10 |
| Landscape image during scrolling and for 580 ms afterward | 10 | 7 |
| Landscape image while browsing | 7 | 1 |

Each cell covers two 32-press routes. Reverse the order of the three
conditions for the second pass. In a separate 100 ms comparison, the
image wrapper had 20 such gaps, the image had three and the control had
29. The process and script timings did not show a consistent reduction.
The measurements do not identify a specific GPU operation.

Keep the hint on the image only. The browser decides whether to allocate
a layer. Do not retain offscreen images, add a second image cache or
increase the number of cards to prepare artwork. The filter popup, panel
exit, loading, window blur, a hidden document and runtime suspension must
disable the hint. On webOS 25, the system screensaver can remove focus
without changing document visibility or starting the app screensaver.

## Phase 62: compact navigation

The compact experiment leaves the mode's overhang unchanged. When the
grid has one spare row, [destination tracking](../HELPERS.md#usegriddestination)
asks Enact to center rapid vertical jumps below the first row. The
previous row can remain in the window. The first move and held keys still
use Sandstone. Keep the one-frame guard for unmounted destinations.

An intermediate build used half the row spacing as an inset instead.
That build kept the preceding row mounted for 60 of 64 Up presses.
The first rapid Down jump could move all cards outside the viewport
before the next row mounted. The centered build keeps part of the old
row in view on the tested layout. Do not hardcode the measured offset.

### Library window comparison

Use the Phase 60 static surface and instant poster build, with the same
decode hints, motion glass and destination tracking. Enable the image
hint with `REACT_APP_LIBRARY_IMAGE_LAYERS=1`. Add
`REACT_APP_LIBRARY_BALANCED_WINDOW=1` for the 12-card comparison. Normal
mode uses 12 cards in both builds. The inset was a trial, not a setting.

1. Run 12 Down and 12 Up at 480 ms in Elegant Normal.
2. Run 16 Down and 16 Up in Elegant Performance at 160, 100, 100 and
   160 ms. Repeat in Classic Performance. Hold 650 ms before each reversal.
3. Use the same 16-row route at 160 and 100 ms in Elegant Performance+
   and then in Elegant Normal.
4. Repeat the 480 ms control. Check focus at each interval, at the turn
   and after settling. Stop if the session loses focus. Exclude wake input
   and interrupted passes. Start a replacement run from card zero.

All 432 presses per run reached the expected card by the next check.
The timing trace includes the hold in the turn check. Use `roundTrip`
separately to check the turn before the hold. The table pools callback
intervals across each run. Focus time ends at the focus event, not paint.
Long gaps exceed 100 ms. The tail lasts 1320 ms after the input period.
Renderer PSS is the median and maximum of active one-second samples.

| Window and image treatment | Callback p95 (ms) | Long gaps input / tail | Focus p95 (ms) | PSS (MiB) |
| --- | ---: | ---: | ---: | ---: |
| Prior balanced, no hint | 84 | 104 / 9 | 23 | 60.9 / 68.5 |
| Inset, no hint | 95 | 120 / 2 | 44 | 63.6 / 75.3 |
| Inset with hint | 51 | 12 / 0 | 22 | 58.9 / 68.7 |
| Center with hint | 50 | 9 / 0 | 22 | 59.0 / 70.8 |
| Center after reopening Library | 51 | 12 / 1 | 23 | 69.3 / 79.3 |
| Balanced with hint | 51 | 6 / 0 | 18 | 63.0 / 72.4 |
| Balanced with hint and window focus guard | 48 | 5 / 0 | 17 | 60.9 / 70.8 |

Use the two balanced builds to compare the hint without changing the
window. The four Performance passes at 100 ms had a median input spacing
of 102 ms in both builds. Callback p95 fell from 123 to 66 ms. At 160 ms,
median spacing was 161 ms in both builds. Callback p95 fell from 78 to
47 ms. Timing varies between runs. The first pair of compact runs also
shows why the median PSS from one session cannot establish a saving.

The final balanced build reached all 432 targets during key dispatch.
The prior balanced build reached 427 during dispatch and the other five
by the next check. With the window focus guard, Performance callback p95
was 66 ms at 100 ms and 44 ms at 160 ms. Median input spacing was 103
and 161 ms. The longest single callback gap was 163 ms. The hint reduced
the frequency of stalls, but it did not remove the worst stall.

### Same-package control

On the installed 12-card build, override only the grid images' computed
`will-change` value. Compare `auto` with `transform` in Performance.
Verify all 12 values before each route. Run each pair in both orders
at 100 and 160 ms. Reverse the starting condition between speeds and
between themes. Remove each override after its route.

| Key cadence | Image hint | Median spacing (ms) | Callback p95 (ms) | Long gaps input / tail | Immediate focus |
| --- | --- | ---: | ---: | ---: | ---: |
| 100 ms | Off | 102 | 127 | 63 / 5 | 123 / 128 |
| 100 ms | On | 102 | 69 | 5 / 0 | 128 / 128 |
| 160 ms | Off | 161 | 81 | 16 / 1 | 128 / 128 |
| 160 ms | On | 161 | 45 | 1 / 0 | 128 / 128 |

All 512 steps reached the expected card by the next check. Both themes
showed fewer long gaps with the hint at each cadence. This control keeps
the package, process, window and artwork policy constant. It does not
isolate a specific paint or compositor operation.

### Focus and artwork

The six-pass `viewport` check used both themes, Normal at 160 ms and
both reduced modes at 100 ms. All settled targets fit inside the grid
with complete images. No sampled image path identified a different item.

| Window with hint | Samples | No card | No ready image | None above 5% opacity |
| --- | ---: | ---: | ---: | ---: |
| Inset | 1027 | 2 | 2 | 4 |
| Center | 975 | 0 | 2 | 6 |
| Balanced | 997 | 0 | 0 | 0 |
| Balanced with window focus guard | 1033 | 0 | 0 | 1 |

Four 16-row routes with no hold and six 36-row routes with a hold had
no late steps in either window. Long gaps on those routes totaled 2 and
9 for center, 6 and 13 for balanced. The centered build reached all three
columns, suppressed OK on the old card and stopped held keys at release.
Its separate 240, 160 and 100 ms bursts reached index 48 by the last release.
Back from filters restored the trigger in both themes, including Performance+.
In the final balanced build, one Classic Performance+ sample had no ready
image above 5% opacity. The settled target was ready. These checks measure
the DOM and computed styles, not frames presented by the TV.

### Sustained navigation and focus loss

Run eight 36-row round trips at 160 ms in Elegant Performance. Each
window reached index 108 and returned to zero on every route. All 576
steps per window reached their targets by the next check. Listener and
layout object counts stayed constant within each run. The two processes
had different histories. Do not compare the absolute listener counts.

| Window | Median active PSS (MiB) | Peak active PSS (MiB) | PSS after 30 s idle (MiB) |
| --- | ---: | ---: | ---: |
| Center, nine cards | 67.3 | 77.5 | 52.1 |
| Balanced, 12 cards | 68.5 | 76.2 | 51.5 |

With the system screensaver active, the document stayed visible and
the app did not report suspension. Window blur removed the viewport
attribute and changed the image hint from `transform` to `auto`. Window
focus restored the hint and card zero. The final filter checks removed
the hint from all 12 images while the popup was open. Back restored
focus to the trigger in all seven cases. The controls and card shells
did not receive the hint.

Use the 12-card window with the image hint for the next physical remote
comparison on this TV. Keep both switches opt-in. The compact window
did not show a consistent memory advantage. Renderer PSS does not include
all GPU allocations. Repeat on a lower-memory TV before choosing defaults.
Check held keys, visible pointer takeover, poster transitions, clipping
and navigation immediately after wake. A successful focus handoff does
not rule out a transient empty viewport.

## Phase 63: physical input

On the webOS 25 TV, TestUser tried rapid taps, a reversal, held Down,
release and Magic Remote pointer takeover in Elegant Normal. The selected
card followed the pointer. In Classic Performance+, the operator reported
no filter Back, navigation or contrast issue but saw square corners on
unfocused posters. The poster had a zero radius. The rounded parent also
contained the title, so it did not round the bottom of the artwork.

The temporary correction kept one rounded clip on the artwork instead
of the entire card. Border-box sizing reduced the image wrapper from
570 to 568 pixels on this layout. All 12 wrappers had a 24 px radius.
The operator confirmed the corners and focus border while scrolling.
Those are observed sizes, not CSS requirements. The physical checks used
the earlier development build with a temporary style, not the final IPK.

## Phase 64: consolidation

The final style keeps the image, loading hint, progress bar and badges
inside the rounded clip. The wrapper does not paint a second gradient
under the bitmap. The placeholder and loading hint retain their surfaces.
The app no longer runs a second image-decode queue. Home changes the
Elegant toolbar only during motion. Library does not run a motion timer.

### Matched controls

Use the Phase 62 package and the 12-card window. Apply temporary styles
through stable card and image classes. An earlier diagnostic selector
matched the changing item index. Its absolute timings did not reproduce
with stable classes. Exclude those passes and an interrupted Classic run.

For the gradient comparison, keep rounded artwork, border sizing and layer
hints identical. Run two passes per treatment in each of four conditions:
both themes in Performance at 100 ms, Elegant Normal at 100 ms and Classic
Normal at 160 ms. Alternate the first treatment across conditions and
reverse the pair on the second pass. All 256 steps per treatment reached
the target immediately. The callback p95 was 74 ms with the gradient and
37 ms without it. Gaps above 100 ms during input fell from 17 to zero.

For the decode comparison, remove the gradient and run both themes in
Performance at 100 and 160 ms. Disable the app's explicit decode method
only on the 12 test images for the browser-only passes. Restore each
method after its pass. The browser continues to load and decode the image.

| Cadence | Explicit calls | Callback p95 with / without queue | Median key spacing with / without |
| --- | ---: | ---: | ---: |
| 100 ms | 351 | 40 / 38 ms | 101 / 101 ms |
| 160 ms | 360 | 33 / 31 ms | 161 / 161 ms |

Both treatments reached all 256 targets during dispatch with no callback
gaps over 100 ms. The queue did not improve timing on this route. This
comparison does not predict cold network latency or physical display FPS.

### Packaged Library comparison

The ordinary development package used the [current defaults](#current-defaults)
on the webOS 25 TV (Chromium 120, memory bucket 2). TestUser opened Movies
with three columns. The two Phase 62 rows are earlier runs of the same
14 routes, not simultaneous controls. Each run used 432 separate presses.
The first and last routes used 12 rows each way at 480 ms. The others
used 16 rows each way at 100 or 160 ms with 650 ms extra before reversal.

| 12-card window | Immediate targets | Focus p95 | Callback p95 | Gaps over 100 ms, input / tail | Active renderer PSS, median / peak |
| --- | ---: | ---: | ---: | ---: | ---: |
| Phase 62 without image hints | 427 | 23 ms | 84 ms | 104 / 9 | 60.9 / 68.5 MiB |
| Phase 62 with image hints | 432 | 17 ms | 48 ms | 5 / 0 | 60.9 / 70.8 MiB |
| Phase 64 without experiment flags | 432 | 15 ms | 32 ms | 0 / 0 | 54.0 / 64.1 MiB |

All three runs reached the correct targets by the next check. The longest
callback gap during input in Phase 64 was 74 ms. The p95 values use pooled
observations during input. Each tail covers 1320 ms after input. The
inspector measures focus events and animation callbacks, not visible paint.
The processes had different histories. The PSS values do not establish a
memory saving or include all GPU allocations.

Separate viewport runs covered both themes and all three performance modes.
Each of the 1,374 samples had at least one ready, visible image. The path
checks found no artwork ID mismatch. The test does not require every poster
to be ready during motion. All 12 settled destinations had ready artwork
and fit inside the viewport. All 12 wrappers retained the rounded clip
before and after each route. Back restored the filter trigger in seven
checks. The popup removed all 12 image hints. Window blur from the system screensaver
also cleared the hints while the document stayed visible.

Four fast 16-row round trips and six 36-row round trips reached every
target during dispatch. The long routes reached index 108 and returned to
zero. None of the 560 moves in these separate tests had a callback gap
above 100 ms. These checks cover one TV. They do not establish behavior on
lower-memory sets, earlier engines or a cold image cache.

In a separate wake test, both the system and Breezyfin screensavers were
active. The driver sent a dismissal key and waited 750 ms. The grid test
started 759 ms after window focus returned. TestUser moved 16 rows down
and back at 160 ms per step. All 306 samples had visible artwork. Focus
returned to index zero. The test did not cover keys during dismissal.

### Packaged Home comparison

On the same TV, use Elegant in Normal mode with a live backdrop.
Move eight cards right and eight left in Continue Watching at 330 ms per
step. Run the conditions in the order shown, then reverse the order.
The measurements below are callback p95 values during input.

| Toolbar | First run | Second run |
| --- | ---: | ---: |
| Keep the live backdrop | 64 ms | 67 ms |
| Use the default temporary static surface | 51 ms | 43 ms |
| Keep the static surface | 38 ms | 48 ms |

All 96 presses reached their targets during dispatch. No callback gap
exceeded 100 ms during input. Keep the temporary surface: both runs were
faster than continuous live blur, and the toolbar can restore the selected
theme after scrolling stops. Two passes do not establish an advantage for
a permanently static toolbar across other devices or rows.

## Phase 66: Home diagnosis

The test used the installed develop build on webOS 25, Chromium 120, at
1920 x 1080. TestUser had five Home rows and ten cards in Continue Watching.
Two instrumented round trips produced 32 focus changes and 28 horizontal
scrolls. The observer saw no DOM mutations or new image loads in the
selected row. The panel changed the toolbar motion attribute. These
observations do not exclude React work.

At 160 ms per press, hiding only the poster images or the panel backdrop
left callback p95 between 58 and 67 ms. Preventing horizontal scrolling
reduced p95 to 23 and 24 ms but hid the destination. Do not use that
control as a navigation policy.

The same rounded box painted the gradient and the changing border.
Removing the gradient reduced p95 from 59 and 69 ms to 23 and 24 ms.
Removing the gradient also changed the surface under transparent and
pending images. Moving the gradient inside the border reduced contrast
over bright artwork. The selected backing extends under the border.

## Phase 67: Home poster backing

The [cinematic backing](../THEMES.md#cinematic-home-cards) uses a
non-interactive pseudo-element. The image retains the border, artwork
clip and bottom fade. There is no extra DOM node, per-card compositor
hint or change to Spotlight, image requests or the toolbar timer.

### Repeat the Home round trip

1. Use the same TestUser catalog, viewport and settings on both builds.
   Start with Elegant in Normal mode and a live backdrop. Focus the first
   Continue Watching card. Check that the row has at least nine cards.
2. In an authorized inspector, run
   [`matchedRoutes`](../scripts/benchmarks/measure.mjs) with
   `horizontal: true` and `control: domControl({active, key, row: 'Continue Watching'})`.
   The caller must verify TestUser, the foreground Home row and no playback
   in `active`. The `key` callback must send a keydown and keyup pair to
   the focused card. Stop on real input, account changes or focus loss.
3. Each pass moves eight cards right and eight left. Use 330, 160, 160
   and 330 ms per pair in that order. Each pass has a 400 ms pause, a
   180 ms sampling lead, a 650 ms hold at the turn and a separate 1100 ms
   tail. Do not wait for focus or a paint before the next pair. Check
   the turn at index eight and the return to index zero.
4. Pool the rounded animation callback intervals during input, including
   the lead and turn, but not the tail. Report nearest-rank p95. Measure
   synchronous dispatch separately. Check the target during dispatch and
   after each interval. Ready means the image completed with positive
   natural width and the current source matched the requested URL.
   These signals do not measure display FPS or prove that pixels appeared.

### Packaged results

| Build | Callback p95 at 330 / 160 ms | Pooled p95 / max | Immediate focus / ready at next input | Renderer PSS median / peak |
| --- | ---: | ---: | ---: | ---: |
| Original | 43 / 65 ms | 52 / 88 ms | 64 / 64 | 50.0 / 50.6 MiB |
| Separate backing | 24 / 25 ms | 24 / 51 ms | 64 / 64 | 52.4 / 55.8 MiB |
| Separate backing, warm repeat | 24 / 26 ms | 24 / 55 ms | 64 / 64 | 41.1 / 42.4 MiB |

No input or tail interval exceeded 100 ms. The first launch check found
five loaded posters before the timed route. All ten were ready before the
repeat. Sample renderer PSS once per second. Assign each sample to the
midpoint of its timestamp second. Include only samples in the input window.
Session variation exceeds the median difference in the paired tests.
Do not infer a memory saving. PSS does not include all GPU allocations.

### Same-build controls

For A, suppress the cinematic backing and restore the gradient to the
image box on the tested row. For B, keep the packaged style. At 160 ms,
use ABBA then BAAB. At 330 ms, use BAAB. Keep the 650 ms turn. The
controls use a 500 ms pause and a 940 ms tail outside the input samples.
Remove temporary rules after each run.

| Pace | Callback p95 A / B | Dispatch p95 A / B | Median PSS A / B | Presses per style |
| --- | ---: | ---: | ---: | ---: |
| 160 ms | 61 / 27 ms | 11 / 10 ms | 42.6 / 43.1 MiB | 64 |
| 330 ms | 34 / 21 ms | 12 / 11 ms | 39.5 / 39.7 MiB | 32 |

All 192 paired inputs reached the intended card with its image ready.
All 16 scroll offsets matched the original route in a separate geometry
check. The image box remained 602 x 339.5 CSS pixels with 24 px corners.
The toolbar restored its 16.8 px blur and color filter after motion.
With the new backing at 160 ms, callback p95 was 39 ms with continuous
glass, 28 ms with the existing timer and 25 ms with static surfaces.
Keep the timer.

One 16-press pass per theme and mode at 160 ms gave the following
callback p95 values. All 96 presses on each build reached their targets.

| Mode | Classic before / after | Elegant before / after |
| --- | ---: | ---: |
| Normal | 77 / 33 ms | 65 / 30 ms |
| Performance | 64 / 29 ms | 55 / 25 ms |
| Performance+ | 54 / 22 ms | 54 / 23 ms |

These are synthetic key pairs on one TV. Check physical input, cold
artwork and earlier engines separately. The [manual checks](../CHECKS.md#browse-home-and-watchlist)
cover pointer entry, focus contrast and regular rows.

### Same-glass poster experiment

A temporary inspector prototype replaced only the ten poster images with
a Lightning 3.14.0 and Blits 2.18.0 WebGL layer. Both paths kept the
installed Home panel, backdrop, rounded borders, fade, badges, text,
Spotlight and native scroll. The same toolbar applied the blur and SVG
filter. This test did not implement those effects in Lightning.

The prototype used a 3200 x 340 canvas with 640 px of extra artwork on
each side of the viewport. The layer moved with the native scroller.
Each draw updated the origin of the buffered area. The renderer used a
96 MiB texture budget. The DOM control hid the layer but kept the context
and textures. Do not compare the two paths as independent memory samples.

Each cell gives callback p95 in ms for **DOM / Blits**. Alternate the
order of the two paths and then reverse the order of the conditions.
Each path ran four 16-press passes per cell. All 640 presses reached the
expected target. No input gap exceeded 100 ms.

| Toolbar | 160 ms per pair | 330 ms per pair |
| --- | ---: | ---: |
| Existing motion timer | 28 / 27 | 22 / 23 |
| Continuous live glass | 38 / 34 | 27 / 31 |
| Static surface | 22 / 22 | Not tested |

The timing excludes 595 to 666 ms of prototype setup per run. A separate
check sampled 992 visible card rectangles across 248 callbacks. All had
a matching, renderable texture. The buffered area covered each single
step, but a long jump can exceed the buffer before the next draw.

Keep the DOM posters. The small differences changed direction with input
rate and did not justify a second rendering path. The result does not
compare full clients or the cost of a native glass shader.
