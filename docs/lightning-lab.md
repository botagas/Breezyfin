# Lightning Lab: live Jellyfin comparison

The lab is a separate, disposable webOS app. It tests a rendering approach.
It is not a Breezyfin release or an alternative playback engine. The
[build procedure](rendering-candidates.md#build-and-test) targets the
webOS 25 test TV with Chromium 120. Keep the dependencies and generated IPK
outside the repository. Check the package ID `com.breezyfin.lab.lightning`
before installation. Do not replace `com.breezyfin.app`.

The [combined shell comparison](lightning-shell.md) uses the same disposable
app ID. The shell replaces the video probe with read-only Media Details.
Use the shell procedure for glass, cross-panel navigation and cache tests.

The [glass Home comparison](lightning-home.md) uses a separate entry point
with the same disposable lab ID. That build has no Library or playback action.

## Recommendation

Keep the Enact app and the existing playback path. The follow-up
[Home and Library experiments](browse-motion.md) improved input accuracy
and reduced long frame gaps without a framework migration.

- [Matched views](#matched-routes): Lightning improved fast scrolling
  over the basic DOM view. Both views reached the same destinations.
- [Full catalog](#full-catalog-with-the-same-controller): a DOM grid with
  12 reusable cards and a layer hint was competitive with Lightning on
  the test TV. Its sampled process memory was lower.
- [Installed app](#phase-52-transfer-to-breezyfin): the same hint did
  not fix the real grid. Reducing the cost of the glass surfaces and
  nested clips had a larger effect.
- [Input bursts](#input-bursts): both lab views tracked rapid changes
  before the previous scroll completed. The production grid sometimes
  stayed on the same row for several presses. A queue of every keypress
  introduced seconds of delay.

The [Phase 65 comparison](renderer-comparison.md) repeats the routes
with the optimized app, hinted DOM cards, Lightning and a WebGL2 poster layer.
See the [next comparison](#next-comparison) for the conditions that
would justify a larger change. No lab controller, package or setting is
part of the production app.

## Live TV procedure

1. Open the lab. Generated cards must appear without network access.
   Select Connect, enter the trusted Jellyfin server address and use Quick
   Connect from TestUser. Prefer HTTPS. A different account must not open
   the library. Press Back during authorization to test cancellation.
2. Select Movies. Check the first card, cross a page boundary and reverse
   direction. Check the short final page. Open Details on an appended card.
   Back must return to the same selection. Test the pointer, wheel and remote
   separately. Select Theme to change the lab palette.
3. Open Home. Move horizontally, change rows and return. Each row must retain
   its selection. Back closes Details before leaving Home. Compare the
   Continue Watching row with the same account in Breezyfin.
4. On an authorized test item, press OK in Details for a muted original-file
   test. OK pauses or resumes. Left and Right seek by ten seconds. Back
   must release the media element. Change applications during playback.
   On return, verify that the video stopped and the selected card is usable.
5. Select Sign out, or await `window.lightningLab.reset()` in the lab inspector.
   Verify that the lab returns to generated cards. Return Breezyfin to Home.
   Do not log out the main app or clear its data.

The [lab session](../scripts/benchmarks/lightning/session.mjs) uses a separate
device ID, stores no account in the production account store and keeps the
token in memory. Requests use the configured server base path. The native
video URL requires a token because the media element cannot set the request
header. Do not print URLs, raw inspector state, Quick Connect details, item
IDs or response bodies. Logout on page exit is best effort. Sign out explicitly
before uninstalling or replacing the package.

## Scope

- The [query adapter](../scripts/benchmarks/lightning/queries.mjs) reuses the
  app's Jellyfin query builders. Movies uses the shared page size, currently
  30. The [pager](../scripts/benchmarks/lightning/catalog.mjs) advances by
  server rows, removes duplicate IDs and retains the loaded metadata.
  The lab requests more items within 12 positions of the loaded boundary.
  Select Movies to retry a failed page. Home requests four rows independently.
- The [controller](../scripts/benchmarks/lightning/app.mjs) accepts a
  [Lightning view](../scripts/benchmarks/lightning/view.mjs) or a
  [standalone DOM view](../scripts/benchmarks/lightning/dom-view.mjs).
  The DOM view can use a [WebGL2 poster layer](../scripts/benchmarks/lightning/poster-layer.mjs).
  Each bundle includes only the selected backend. The two builds share
  the same lab package ID, user interface and inspector entry point.
- The [browser](../scripts/benchmarks/lightning/browser.mjs) reuses 12 card
  slots with a 230 ms scroll curve. The two palettes do not reproduce the
  production themes, toolbar effects, Spotlight or accessibility behavior.
  The lab has no production Hero, filter menus or full Details panel.
- The [artwork pool](../scripts/benchmarks/lightning/artwork.mjs) prioritizes
  the selection, permits three concurrent preparations and retains at most
  36 object URLs and 8 MiB of compressed data. It cancels obsolete requests
  and releases evicted URLs. It requests 400 px WebP first and retries the
  original format on failure. The [local platform adapter](../WORKAROUNDS.md#wa-016-object-urls-in-the-standalone-lightning-lab)
  preserves object URLs under `file:`.
- The [video probe](../scripts/benchmarks/lightning/probe.mjs) opens a static
  local-file source with the browser's default tracks. It does not negotiate
  a transport, report play state, select audio or recover a bad seek. It
  requests an available SRT or WebVTT track as VTT and displays plain cue
  text through the selected view. It does not implement ASS or bitmap subtitles.

## Measurement

Use the exported functions in [measure.mjs](../scripts/benchmarks/measure.mjs)
in an authorized inspector. Focus the first Movies card or the first card
of Continue Watching. The installed Enact app requires an `active` predicate that
verifies TestUser, document focus, the current panel and absence of playback.
The helpers reject hidden documents and sessions with
`data-bf-runtime-suspended="true"`. Dismiss the app screensaver outside
the route and wait for focus restoration before starting.
Its `key` callback must send a bubbling, cancelable keydown and keyup pair
to the focused card. The lab dispatches to its own document handler.

```js
// In either lab build
await measure({count: 12, pace: 480});
await measure({count: 8, pace: 330, horizontal: true});

// In Breezyfin, on the corresponding panels
await measure({control: domControl({active, key}), count: 12, pace: 480});
await measure({
  control: domControl({active, key, row: 'Continue Watching'}),
  count: 8, pace: 330, horizontal: true
});
```

Each route sends the specified count in each direction. Start a fresh run
after an interruption, late movement or focus loss. A toolbar index is not
a grid index. Reject sessions with a screen saver or an unexpected account.
Do not count a failed route as a successful timing sample.

Times are median, p95 and maximum in milliseconds. Frame gaps measure browser
animation callbacks. The second callback measures time from input dispatch,
not from focus. Breezyfin image completion requires positive natural width.
The lab checks the current slot and URL on the Lightning texture event
or the DOM image load event. None of these events
proves correct pixels on screen. Check pixels separately from the timed run.
First artwork and first window measure URL binding, not a GPU upload.
Measure application process memory separately from the renderer's estimate.

## Phase 48: live Library

The test TV ran the Phase 43 develop build with Library decode hints enabled
and the separate Lightning Lab 0.0.2. The lab used Blits 2.18.0, Lightning
Renderer 3.14.0, WebGL, a 1920 x 1080 layout and a 3840 x 2160 buffer.
The installed DOM control used Elegant with animations enabled. The lab
used rectangular cards, simpler text and no live glass effects. The TV
inspector sent key pairs, not physical remote input. These tests did not
clear the HTTP cache.

The initial packaged lab fetched and decoded artwork but failed to display
the textures. The [object URL adapter](../WORKAROUNDS.md#wa-016-object-urls-in-the-standalone-lightning-lab)
fixed the packaged path. In the corrected build, the first 30 of 515 movies
arrived at 131 ms, the focused URL at 302 ms and the first 12 URLs at
605 ms after the catalog request started. Three catalog reloads without
restarting the app took 107 to 130 ms to receive metadata, 238 to 316 ms
to acknowledge the selected texture and 463 to 538 ms to bind all 12 URLs.
These times exclude sign-in and application startup.

The following four passes used the same measurement function with 12 Down
and 12 Up inputs at 480 ms. All selections were correct. All selected images
were ready by the end of each step. These are warm app comparisons, not
cache-matched comparisons of first launch.

| Movies | Frame p95 ms | Focus p95 ms | Second callback p95 ms | Gaps over 100 ms |
| --- | ---: | ---: | ---: | ---: |
| Breezyfin A | 116 | 12 | 79 | 18 |
| Breezyfin B | 110 | 12 | 76 | 17 |
| Lab A, default margin | 27 | 2 | 62 | 0 |
| Lab B, default margin | 22 | 3 | 40 | 0 |

With the default margin, 13 and 3 of 24 lab selections lacked a texture
acknowledgement at the second callback. The corresponding DOM checks found
zero incomplete images. A loaded DOM image is not equivalent to a resident
GPU texture. Fast focus alone does not establish fast artwork presentation.

### One-row preload

The lab starts with the renderer's default margin. The inspector can call
`window.lightningLab.setPreload(true)` to extend the renderer bounds by
591 logical pixels above and below the viewport. The margin does not change
the number of mounted slots, the image queue or the Jellyfin page size.
Use `false` to restore the control. Sign-out resets the switch. Use
`await window.lightningLab.reload()` between fresh catalog passes. Wait for
the first window. Do not reload the document, which would end the session.

| Route | Margin | Frame p95 ms | Selected texture p95 ms | Not acknowledged at callback 2 | Pool requests | Gaps over 100 ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| 24 steps, 480 ms, first | None | 27 | 199 | 13 | 36 | 0 |
| 24 steps, 480 ms, repeat | None | 22 | 143 | 3 | 12 | 0 |
| 24 steps, 480 ms, first | One row | 26 | 2 | 0 | 36 | 0 |
| 24 steps, 480 ms, repeat | One row | 23 | 2 | 0 | 12 | 1 |
| 24 steps, 480 ms, reverse order | One row | 24 | 2 | 0 | 36 | 0 |
| 24 steps, 480 ms, reverse order | None | 26 | 180 | 18 | 36 | 0 |
| 48 steps, 330 ms | None | 29 | 204 | 44 | 108 | 0 |
| 48 steps, 330 ms | One row | 26 | 2 | 0 | 108 | 0 |
| 24 steps, 240 ms, warm | One row | 29 | 2 | 0 | 12 | 0 |
| 24 steps, 240 ms, warm | None | 27 | 142 | 7 | 12 | 0 |

All selected textures were ready by step end. One-row preload often
acknowledged a texture **before** the next input. The 2 ms figure measures
the time to observe that state after input, not a 2 ms network fetch,
decode or visual transition. Renderer estimates ranged from 66 to 96 MiB
with preload and 70 to 96 MiB without it. Cleanup timing affects the
reading. Keep the two measurements separate from process PSS.

### Full catalog

Start at zero. Press Down 171 times at 330 ms, then Right to the final
item, index 514. Right and Down must not move past the end. Open Details,
press Back and confirm the same selection. Both trials loaded 515 movies
in 18 pages. The final page contained five items. Each run issued 515 pool
requests, loaded all images, evicted 479 and ended with 36 entries. Neither
run recorded a texture error or a missing selected image at step end.

| Margin | Not acknowledged at callback 2 / 171 | Frame p95 / max ms | Second callback p95 ms | Sampled peak process PSS MiB |
| --- | ---: | ---: | ---: | ---: |
| One row | 30 | 29 / 57 | 38 | 117 |
| None | 170 | 30 / 125 | 61 | 113 |

The one-row trial ran first. At dispatch, 21 focused URLs were still
unbound in that trial versus zero in the second trial. The browser and
server caches were not reset. The result supports earlier texture
preparation, not a claim about cold network performance or a memory cap.

In a separate 168-step sequence at 330 and 240 ms, the lab retained 36 URLs,
reported no failed images and recorded two gaps over 100 ms. Process
proportional set size (PSS), sampled at three-second intervals, peaked at
117 MiB and returned to 39 MiB. The renderer estimate fell from 95 to
67 MiB after idle. The configured 96 MiB cleanup threshold and 70% target
are not hard limits on process memory. A further 100-step pass reached
180 loaded records. The cache evicted 240 entries and the pool issued
240 requests. Pool requests are not a count of network transfers.

## Phase 49: Home and Details

The first lab Home request took 396 ms to populate the first row and
630 ms to acknowledge its selected texture. Four rows were available.
The first row contained 12 items. Eight Right and eight Left inputs at
330 ms returned to item zero on both passes. Injected vertical moves
restored the selected column in each row. Enter opened Details and Back
returned to the same selection. Palette switching retained navigation.
Separate mouse, click and wheel tests exercised the grid. A separate GPU
readback found varied artwork and title pixels. This check did not establish
typography, content identity or physical pointer accuracy.

| Continue Watching | Frame p95 ms | Focus p95 ms | Second callback p95 ms |
| --- | ---: | ---: | ---: |
| Breezyfin A / B | 69 / 55 | 41 / 10 | 64 / 67 |
| Lab A / B | 23 / 21 | 7 / 3 | 52 / 36 |

These are paired runs of the shared measurement function on the final
lab build. No interval exceeded 100 ms. All selected images passed the
respective readiness check by the second callback. With only 16 inputs,
the p95 of per-input measurements is the maximum.

### DOM controls

The following diagnostics used the installed Normal-mode grid. Temporary
changes to animation attributes and card clipping do not change the JS
profile or grid overhang. Restore the original attributes and remove test
styles in a finally block. Keep all saved settings unchanged.

Send 24 Down and 24 Up inputs at 330 ms. Observe `focusin` inside
`#library-grid`. Count a miss if the expected adjacent item does not
have focus at step end. Stop before an Up input could leave the first
row. The following diagnostics include incomplete routes. Do not pool
them with successful timings above.

| Temporary style | Moves / sent | Frame p95 ms | Gaps over 100 ms |
| --- | ---: | ---: | ---: |
| Normal | 46 / 48 | 101 | 17 |
| Normal, reverse test order | 44 / 46 | 104 | 19 |
| Performance, one rounded clip | 45 / 48 | 82 | 7 |
| Performance, one clip, reverse order | 48 / 48 | 76 | 4 |
| Performance+, one clip | 48 / 48 | 43 | 0 |
| Performance+, one clip, reverse order | 48 / 48 | 40 | 0 |
| Performance, one clip, no transitions or animations | 48 / 48 | 82 | 3 |
| Performance, one clip, no filters | 48 / 48 | 40 | 0 |
| Performance, both clips, three backdrop blurs off | 48 / 48 | 55 | 12 |
| Performance, one clip, three backdrop blurs off | 48 / 48 | 44 | 0 |
| Same, repeat | 48 / 48 | 40 | 0 |

The three surfaces were the compact Elegant tab strip, selected Libraries
icon and Search/Filter pill. Removing the tab strip blur alone still missed
two moves. With all three disabled and one clip, a faster 240 ms run missed
four of 24 moves despite zero gaps over 100 ms. Separate focus delivery from
rendering cost. Injected key pairs do not establish physical key-repeat
behavior. These controls do not justify removing theme effects globally.

## Phase 50: video below the canvas

These are muted, static-file tests on the corrected 0.0.2 lab, not verified
display modes. Start time runs from opening the probe to the first
`playing` event. It excludes the inspector's movie lookup.

| Test movie | Source metadata | Dimensions | Start ms | Text cues loaded |
| --- | --- | --- | ---: | ---: |
| Spirited Away | SDR | 1920 x 1080 | 1934 | Off |
| Suzume | HDR10 | 3840 x 1606 | 1215 | 2045 |
| Rental Family | DOVIWithHDR10Plus | 3840 x 2160 | 519 | 641 |

For each 4K source, a separate sample found cue text pixels and a transparent
region outside the overlay. Back removed the video and restored browsing.
Switching to Breezyfin during playback removed the hidden lab video. The
session was initially present in the background. After a longer absence,
the lab reopened offline. Do not rely on session retention after suspension.

Spirited Away initially reported both requested positions. After playback
advanced, the clock showed 22:27.779 for a 22:47 seek and 22:49.306 for
a 23:06 seek. A paused ten-second seek also rolled back on resume. A
renderer change does not replace the production position checks and recovery.
Physical confirmation of HDR or Dolby Vision, subtitle readability, sound
and synchronization remains separate from these probes.

## Phase 51: isolate navigation from drawing

The standalone DOM build replaces the Blits view, not the controller.
It uses the same queries, 12 slots, card positions, selection logic, motion,
artwork pool and probe. It does not load Lightning or mount a canvas.
Both builds use a temporary canvas to generate the offline sample images.
Compare this control with Lightning to isolate the view. Compare both
with Breezyfin to assess the complete application. The lab records a
logical index, not Spotlight focus or an accessibility announcement.

### Matched routes

Run the four Movies routes in table order, without reloading the catalog.
Then open Home and run the two horizontal routes. The DOM build ran first.
The second build used Lightning with the one-row margin. The lab used
the default DOM configuration without individual card layer hints.
The pool issued the same number of requests in each pair.

| Route | Pool requests per view | Frame p95 ms, DOM / Lightning | Second callback p95 ms, DOM / Lightning |
| --- | ---: | ---: | ---: |
| Movies, 24 inputs at 480 ms | 36 | 25 / 25 | 35 / 46 |
| Movies, repeat | 12 | 21 / 21 | 41 / 39 |
| Movies, 48 inputs at 330 ms | 84 | 36 / 28 | 42 / 55 |
| Movies, 24 inputs at 240 ms | 12 | 50 / 34 | 45 / 56 |
| Home, 16 inputs at 330 ms | 6 | 61 / 24 | 71 / 48 |
| Home, repeat | 0 | 61 / 21 | 104 / 39 |

Each view completed 152 inputs. Neither view had a missing selected
image at step end. One Lightning texture was not ready at the second
callback on the 48-input route. Lightning recorded one gap over 100 ms
on that route. DOM recorded one on the 240 ms route and two on the
second Home pass. The measured difference between views depends on the
route and on the DOM layer policy below.

### Input bursts

Use Movies with at least 49 available items. Start at index zero. Call
`await burst({pace: 240})` in the lab or
`await burst({pace: 240, control: domControl({active, key})})` in Breezyfin.
Repeat at 160 and 100 ms. Return to index zero before each run. Use the
same guards as for `measure`. Each run sends 16 Down pairs without waiting
for focus. After the last interval, allow a further 950 ms for selection
to settle. The expected destination is index 48. Divide the final index
by three to obtain the number of rows traversed. Record the actual input
spacing, not only the requested pace. Do not mix this test with the
strict round trips or physical remote auto-repeat.

| Route | Rows at 240 ms | Rows at 160 ms | Rows at 100 ms | Median input spacings (ms) |
| --- | ---: | ---: | ---: | --- |
| Breezyfin Normal | 11 | 10 | 7 | 241 / 161 / 103 |
| Breezyfin Performance+ CSS and one clip | 13 | 10 | 7 | 244 / 162 / 102 |
| Lab DOM | 16 | 16 | 16 | 241 / 161 / 102 |
| Lab Lightning, default margin | 16 | 16 | 16 | 242 / 162 / 122 |
| Lab Lightning, one row | 16 | 16 | 16 | 241 / 165 / 115 |

Both lab views updated the logical index synchronously on every input.
All runs ended with the selected image ready. In Breezyfin, the next
card was not mounted at dispatch for 12 or 13 inputs out of 16. Sandstone
VirtualList derives the next index from the current target in `useEvent`.
Its `focusByIndex` preserves an unmounted destination until an update.
Several presses may therefore request the same destination. The input
trace supports that explanation but does not prove which events a real
remote delivers.

A separate inspector control delayed each dispatch until the previous
selection arrived. All 16 moves completed. At 240 ms, completion trailed
the final scheduled input by 1983 ms in Normal and 1431 ms with the
temporary Performance+ styling. At 160 ms, Normal trailed by 2971 ms.
Discard the interrupted Performance+ run at 160 ms. An unbounded input
queue trades missed movement for continued scrolling after key release.

### Card layer control

The DOM lab moves the grid with a vertical transform. Its horizontal
animation updates the card and row label positions with `left`. Test
whether a compositor hint helps without changing the motion curve.
In the DOM **lab only**, start at the first card. Use the first four
slots for row zero on Home or all 12 slots for Movies. The thirteenth
image belongs to Details. Remove the hint after each trial.

```js
const horizontal = window.lightningLab.state().tab === 0;
const cards = Array.from(document.images).slice(0, horizontal ? 4 : 12)
  .map(image => image.parentElement.parentElement);
try {
  for (const card of cards) card.style.willChange = 'transform';
  await new Promise(resolve => setTimeout(resolve, 480));
  await measure(horizontal ? {horizontal, count: 8, pace: 330} : {count: 12, pace: 240});
} finally {
  for (const card of cards) card.style.removeProperty('will-change');
}
```

In the Home diagnostic, mirroring the horizontal offsets into
`translateX` instead of `left` reduced frame p95 from 65 / 59 ms to
48 / 53 ms. The diagnostic used a style observer. The hint on all
cards and labels without changing `left` measured 19 / 18 ms. With both
changes, the result was 19 / 19 ms. The simpler four-card hint kept
the original layout. At rest the first three cards returned to x
coordinates 24, 676 and 1328. The result does not establish how many
GPU layers the browser allocated.

| DOM lab route | Frame p95 ms without / with hint | Second callback p95 ms without / with hint |
| --- | ---: | ---: |
| Home, 16 inputs at 330 ms, A | 59 / 18 | 91 / 34 |
| Home, 16 inputs at 330 ms, B | 58 / 18 | 60 / 34 |
| Movies, 24 inputs at 240 ms, A | 52 / 22 | 36 / 32 |
| Movies, 24 inputs at 240 ms, B | 50 / 23 | 46 / 33 |
| Movies, 48 inputs at 330 ms | 39 / 23 | 40 / 40 |

The test reversed the order for the second 16- and 24-input pairs.
Each Movies trial restarted the catalog. At 240 ms, each route needed
36 new pool requests. At 330 ms, each needed 108. Home reused the same
row. No selected image was late at step end. These results do not
justify a permanent hint on every card in the production app.

### Full catalog with the same controller

The DOM lab IPK was 37,678 bytes. The Lightning lab IPK was 147,740
bytes. These are separate test builds, not a projection of full app size.
The following runs used the Phase 48 full catalog route at 330 ms.
Use the rounded peak of the sampled browser process PSS during each run.
This metric does not include every graphics allocation.

| Backend | Frame p95 / max ms | Second callback p95 ms | Gaps over 100 ms | Peak process PSS MiB |
| --- | ---: | ---: | ---: | ---: |
| Lightning, one row | 29 / 57 | 38 | 0 | 117 |
| Lightning, default margin | 30 / 125 | 61 | 1 | 113 |
| DOM, default | 50 / 140 | 33 | 2 | 40 |
| DOM, 12 card hints | 24 / 81 | 33 | 0 | 42 |

Both DOM passes retained 137 elements at each sample. Both completed
18 pages and loaded 515 images. The selected image was ready at dispatch
for all 171 Down inputs. All four runs reached the final card, retained
the selection after Details and Back, and ended with 36 cached URLs.
The DOM runs followed the Lightning runs. Filesystem, server and browser
caches may have differed. An earlier DOM hint run lost focus at step
171 and does not contribute to the table.

## Phase 52: transfer to Breezyfin

Return to the installed Breezyfin app, TestUser, Elegant, Normal mode.
Change one surface at a time in the inspector. Restore the original inline
styles and remove the temporary stylesheet after each test. Do not write
to the settings store. Measure on the same panel before changing routes.

### Continue Watching

Send eight Right and eight Left pairs at 330 ms. Breezyfin scrolled ten
mounted cards in a native scrolling container. The lab moved four card
slots for this row. Apply the hint only to the ten cards in the tested
row. The filter controls target the `.elegantTabs::before` surface of
the [compact toolbar](../src/components/toolbar-styles/_toolbar-compact-pill.less).
The `filter` value includes distortion, saturation and brightness.
The `backdrop-filter` value supplies the live blur.

| Temporary control | Frame p95 ms A / B | Focus p95 ms A / B | Second callback p95 ms A / B |
| --- | ---: | ---: | ---: |
| Normal, first pair | 68 / 57 | 25 / 9 | 46 / 38 |
| Card hints | 52 / 52 | 10 / 12 | 39 / 38 |
| Normal, filter comparison | 56 / 57 | 9 / 8 | 33 / 38 |
| Neither filter | 43 / 45 | 9 / 10 | 41 / 35 |
| Neither filter and card hints | 40 / 38 | 10 / 10 | 38 / 36 |
| No backdrop blur | 45 / 46 | 8 / 8 | 36 / 40 |
| No distortion or color filter | 60 / 57 | 9 / 17 | 35 / 40 |

All passes returned to the first card and the initial scroll position.
No selected image was incomplete at the second callback. Disabling the
live blur reduced the longer frame gaps in these runs. The results do
not show a comparable reduction in focus or second callback latency.
Do not extrapolate the four-slot result to all cards or all themes.

### Movies

Start at zero. Send 12 Down and 12 Up pairs at 480 ms. Reverse the order
of each pair. The temporary hint applies to `#library-grid [data-index]`.
The reduced case uses the Performance+ CSS and one rounded clip from
Phase 49. All cases retain the Normal JS profile and 12 mounted cards.

| Temporary control | Frame p95 ms A / B | Focus p95 ms A / B | Second callback p95 ms A / B | Gaps over 100 ms A / B |
| --- | ---: | ---: | ---: | ---: |
| Normal | 117 / 113 | 13 / 14 | 73 / 73 | 17 / 17 |
| Normal and card hints | 113 / 123 | 17 / 21 | 70 / 77 | 22 / 24 |
| Reduced | 32 / 28 | 17 / 11 | 34 / 32 | 0 / 0 |
| Reduced and card hints | 28 / 26 | 16 / 9 | 33 / 35 | 0 / 0 |

All 192 inputs reached the intended item with the selected image ready
by the second callback. In Normal, card hints increased the long gap
count in both orders. In the reduced case, the hints made a smaller
difference than the change in styling. The experiment does not justify
shipping `will-change` on all grid items.

### Held input

For a separate diagnostic, send one Down keydown, 15 more with
`repeat: true`, then one keyup. Use the same guards and settling time as
the burst test. Always release the key on interruption. At 160 and 100 ms
intervals, Normal and reduced styles each reached row six from row zero.
In Normal at 100 ms, focus reached row five at release and then row six.
At 160 ms, 16 separate key pairs reached row eight in Normal and row ten
in the reduced case on this repeat.

Sandstone 2.9.13 uses the Spotlight accelerator. The default policy
accepts the first keydown and then one in three during the first three
seconds of a hold. Six rows in this test match that policy. Do not treat
filtered repeats as ten lost presses. The lab accepts every keydown.
Neither simulated route measures the physical remote's event cadence.

## Next comparison

1. Use the [matched routes](renderer-comparison.md) against the
   [revised Enact grid](browse-motion.md). Keep the same catalog, theme, geometry,
   artwork and input cadence. Report focus separately from frame timing.
2. Keep the production playback and subtitle layers. The static probe
   reproduced the native seek rollback. Neither renderer corrects the
   media clock.
3. Reconsider a new rendering backend only if it improves the complete
   panel repeatedly at comparable visual quality and memory cost. Test
   cold and warm starts, real pointer and 5-way input, accessibility,
   context loss, resume and playback overlays. Verify the oldest supported
   webOS 22 hardware separately. These lab builds target Chromium 120.

The remote runs did not verify physical focus feedback, exact motion,
typography, actual HDR or Dolby Vision output, audio sync or older TVs.
The lab did not implement full Settings, Search, production Home, advanced
subtitles, server playback negotiation or the production accessibility
contract. The results do not rank a complete replacement client.
