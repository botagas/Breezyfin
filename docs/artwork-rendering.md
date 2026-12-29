# Phase 40: artwork rendering

This experiment compares artwork motion, not full panel navigation. It does
not replace the app renderer. The installed Phase 38 develop build used
TestUser on webOS 25, Chromium 120, at 1920 x 1080 CSS pixels with device
pixel ratio 2. The later navbar color change was not installed.

## Reproduce

Use the [standalone module](../scripts/benchmarks/artwork.mjs) in an authorized
test inspector, not the app entry point. Copy the function definition without
the module export into the inspector. Verify TestUser, Home, no playback and
12 distinct decoded 640 x 360 images that permit canvas readback. Supply an
active-session predicate that checks those session and view conditions.
Run one case at a time. For example, with the predicate named `active`:

```js
await benchmarkArtwork({backend: 'webgl2', layout: 'grid', scale: 2, active})
```

Use `row` and `grid`. Start with DOM, Canvas 2D at 1x, WebGL2 at 1x,
Canvas 2D at 2x and WebGL2 at 2x. Backend identifiers are `dom`, `2d` and
`webgl2`. The browser chooses the DOM raster scale. Rotate the order by two
places per round. Alternate the first layout. Allow 550 ms between cases.
Discard interrupted passes. Input, window blur or timeout removes the overlay.

Each case uses 12 images, 512 x 288 CSS pixel tiles, a 1584 x 336 or
1584 x 672 viewport and the same translated DOM labels. DOM moves one
container. Canvas 2D redraws visible tiles. WebGL2 uploads a 2560 x 1080
atlas once and draws 12 instanced quads per frame. The atlas alone needs
about 10.5 MiB of RGBA storage, excluding staging and output buffers.
Only 2x matches the TV pixel ratio. Alpha samples check visible tile centers
and one gap after timing. They do not establish pixel parity.

Setup ends after first draw submission. Ready includes two animation frames,
not guaranteed display presentation. After a 350 ms settling period the probe
moves out and back over 2.8 seconds. Frame intervals come from animation
callbacks, not measured display FPS. The test excludes app card construction,
Spotlight, server paging, new image decoding and video playback.

## Results

Three rounds per case, excluding a pilot and an interrupted run. Values
are medians of the three runs in ms. The range is the lowest and highest
per-run p95 frame interval. No measured motion interval exceeded 50 ms.

| Surface | Setup | Ready | Frame p95 | p95 range |
| --- | ---: | ---: | ---: | ---: |
| Row DOM | 14 | 34 | 18.0 | 18.0-18.6 |
| Row Canvas 1x | 5 | 35 | 22.9 | 18.6-28.7 |
| Row WebGL2 1x | 51 | 72 | 18.4 | 17.9-18.5 |
| Row Canvas 2x | 5 | 39 | 18.0 | 17.7-29.6 |
| Row WebGL2 2x | 53 | 80 | 18.0 | 17.9-27.1 |
| Grid DOM | 17 | 38 | 18.7 | 18.5-25.8 |
| Grid Canvas 1x | 5 | 31 | 18.1 | 18.0-18.2 |
| Grid WebGL2 1x | 73 | 100 | 18.5 | 18.3-25.4 |
| Grid Canvas 2x | 45 | 66 | 21.2 | 18.1-27.2 |
| Grid WebGL2 2x | 103 | 126 | 18.0 | 17.8-29.4 |

Keep the existing DOM renderer for browsing. The small WebGL2 grid p95
difference is within run variation. Each run creates a context and uploads
the atlas. A persistent renderer could amortize that cost, but these tests
do not measure texture replacement or recovery. The 1x Canvas grid reduces
pixel count by 75% versus 2x and is not an equal-resolution win.

The next comparison should keep real focus targets, change the visible
artwork during scrolling and include page append and Back restoration.
Compare input to the second frame, not only animation cadence. Use the
[Phase 38 Library route](tv-responsiveness.md#phase-38-back-library-search-and-settings)
as a reference. Do not extrapolate these results to dense subtitles.

## Phase 41: dynamic grid

Use the same test profile and installed build as Phase 40. Load the
[recycling route](../scripts/benchmarks/recycle.mjs) in the same inspector
scope as the artwork function. Remove the module export from both function
definitions. Keep the remote idle. A case restores the previous focus target
after a normal run.

```js
await benchmarkArtwork({
  backend: 'dom', layout: 'grid', scale: 2, active,
  recycle: recyclingRoute('cached')
})
```

Repeat with `2d` and `webgl2`. Rotate the first backend each round. Test
`cached` and `decode` separately. The former reuses 12 decoded images.
The latter prepares 12 JPEG blobs locally, then assigns fresh object URLs
and awaits decode on each binding. This varies the image resource identity
without downloading new files. It does not model 210 distinct source images.

The fixture recycles four rows of three slots. Two rows fit in the viewport.
Each step binds three incoming cards, moves DOM focus to the middle column
and animates one row. Titles, watched badges, progress bars and focus outlines
remain in the DOM. WebGL2 updates three atlas regions instead of rebuilding
the texture. Each run moves 66 rows down and 12 up. The local list grows
from 30 to 210 items in batches of 30. Appends do not include server calls,
React commits, cache writes or Spotlight traversal.

The 120 ms minimum step interval stresses repeated navigation. Response
starts before binding and ends at the second animation callback after the
focus change. The independent frame sampler runs during decode. A slow
binding can consume the entire 95 ms movement window. This intentionally
measures blocking replacement, not Breezyfin's asynchronous image reveal.
The probe checks DOM focus and identity after each move and checks the
visible slots before and after the route. Canvas readback compares reduced
images against their sources. The checks do not prove frame-by-frame parity.

### Recycling results

The same Phase 38 build ran at 2x on the Phase 40 TV. Each cell reports
the median of three per-run statistics. Durations are in ms. The two
rightmost columns count sampled intervals over 50 ms and browser long
tasks per 78-step route. Binding includes decode when requested and WebGL
texture updates, but not the following canvas draw. Prefer end-to-end
response over binding alone. The heap counter returned zero change at
the available precision. It cannot establish equal memory or GPU costs.

| Workload | Bind p50 | Response p50 | Response p95 | Frame p95 | Gaps >50 | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Cached DOM | 4.5 | 36.1 | 62.0 | 30.1 | 5 | 2 |
| Cached Canvas 2D | 0.5 | 34.9 | 64.5 | 28.5 | 3 | 1 |
| Cached WebGL2 | 10.1 | 41.3 | 82.0 | 30.6 | 8 | 2 |
| Decode DOM | 101.1 | 126.1 | 214.1 | 61.7 | 38 | 12 |
| Decode Canvas 2D | 80.9 | 118.9 | 162.8 | 42.0 | 10 | 3 |
| Decode WebGL2 | 110.0 | 127.2 | 163.2 | 47.6 | 16 | 5 |

All 18 accepted routes completed 78 focus moves each. One DOM decode
attempt lost focus when the screen saver activated. The table uses its
complete replacement. Cached response p95 ranged from 60.4 to 63.0 for DOM,
59.7 to 65.8 for Canvas and 74.3 to 109.9 for WebGL2. Decode ranges were
174.9 to 290.3, 154.4 to 164.7 and 147.5 to 179.7 respectively.

On cached local page additions, median responses were 36.5, 33.9 and 44.4
for DOM, Canvas and WebGL2. During reverse navigation they were 34.3, 35.2
and 43.1. The fixture did not reproduce the earlier App cache stall.

Keep DOM as the baseline. Canvas had fewer long frame gaps during blocking
decode, but DOM decoded directly in attached image nodes while the other
paths used detached images. Test detached image preparation with DOM output
before attributing the difference to the renderer. Compare nonblocking
binding, bounded lookahead, stale completion handling and time to correct
artwork under the same input sequence. Retain the current renderer unless
the alternative also improves real panel navigation and artwork readiness.

## Phase 42: nonblocking replacement

Use the Phase 41 setup with the [image queue](../scripts/benchmarks/imageQueue.mjs)
in the same scope. The example uses the one-row lookahead policy.

```js
await benchmarkArtwork({
  backend: 'dom', layout: 'grid', scale: 2, active,
  recycle: recyclingRoute('decode', {queueFactory: imageQueue, policy: 'ahead'})
})
```

Each step updates labels and focus without waiting for image decoding. A
placeholder hides the old image until the current slot owner publishes.
Late work cannot overwrite a newer assignment. Run
`node --test scripts/benchmarks/imageQueue.test.mjs` to check replacement of
both pending and in-flight work. The probe does not abort an already running
browser decode.

The incoming row is the new bottom row on DOWN and the new top row on UP.
The probe checks whether all three slots have published before the second
callback and before the step ends. These are submission checks, not displayed
pixels. Four rows start populated. The initial moves and first moves after
reversal can reuse existing slots. These runs differ from the blocking
Phase 41 route and must not be interpreted as a speedup over production.

### Phase 42A: scheduling

Two 78-step DOM passes per policy, in opposite orders. All cases use the
same local JPEG workload. Values are counts per pass except for p95 in ms.

| Policy | Response p95 | Incomplete at frame two | Incomplete at step end | Frame gaps over 50 ms |
| --- | ---: | ---: | ---: | ---: |
| Attached image, no cap | 133.1 / 85.0 | 74 / 74 | 7 / 8 | 31 / 27 |
| Detached image, no cap | 81.8 / 123.7 | 74 / 74 | 3 / 12 | 23 / 27 |
| Detached, cap 2 | 99.6 / 79.8 | 74 / 74 | 66 / 60 | 8 / 14 |
| Detached, cap 3 | 92.1 / 81.5 | 74 / 74 | 12 / 4 | 38 / 26 |
| Detached, cap 3, one row ahead | 85.5 / 90.7 | 0 / 0 | 0 / 0 | 30 / 34 |

Two concurrent decodes reduced frame gaps at the expense of visible blanks.
Lookahead improved readiness but not consistently frame pacing. It predicts
the next row from current direction, not future input. There is no network
load in this comparison. Production prefetch must also account for traffic.

### Phase 42B: matched output

All three renderers used the same detached decode queue, three concurrent
jobs and one row of directional lookahead. Each renderer ran first, second
and third once. Each cell is the median of three per-run values. Durations
are in ms. Initial measures two callbacks after the initial surface draw,
before local JPEG preparation and the timed navigation route.

| Backend | Initial | Response p50 | Response p95 | Frame p95 | Gaps >50 | Long tasks |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| DOM | 51 | 67.5 | 109.9 | 58.7 | 44 | 6 |
| Canvas 2D | 83 | 79.2 | 108.1 | 68.9 | 73 | 59 |
| WebGL2 | 253 | 56.1 | 77.1 | 48.6 | 15 | 19 |

DOM and WebGL2 submitted the incoming row by frame two on all 234 moves
each. Canvas missed that deadline 9 times and missed step end 3 times.
Per-run response p95 ranged from 92.6 to 114.2 for DOM, 99.5 to 118.9 for
Canvas and 74.0 to 107.4 for WebGL2. These ranges overlap. The Phase 41
Canvas advantage under blocking decode did not carry over. WebGL2 reduced
frame gaps, but the initial cost and long tasks matter for real controls.
The benchmark rebuilds the surface per case, not per step.

### Phase 42C: sustained navigation

Set `cycles: 2` alongside `policy: 'ahead'` for 156 moves and 390 logical
items per case. Sample the app renderer's proportional set size (PSS) from
Linux `smaps_rollup` at about one-second intervals. Match the renderer
process to the app before sampling. The table uses the last idle sample
before setup, the sampled in-run peak and the last sample 6-10 seconds
after removal. PSS apportions shared pages. It excludes other processes
and does not account for all GPU memory. Do not compare it to JS heap size.

| Backend | PSS before / peak / after, MiB | Response p95, ms | Frame p95, ms | Gaps >50 ms | Incomplete at step end |
| --- | ---: | ---: | ---: | ---: | ---: |
| DOM | 83.0 / 102.0 / 82.9 | 96.2 | 56.0 | 75 | 0 |
| Canvas 2D | 76.5 / 85.9 / 85.8 | 106.4 | 65.2 | 145 | 0 |
| WebGL2 | 82.4 / 91.5 / 81.6 | 119.3 | 59.1 | 61 | 4 |

These are individual passes, not medians. A screen saver interrupted the
first sequence between cases. The table uses repeat DOM and Canvas runs
and the completed WebGL2 run. The earlier Canvas baseline was only 62.5
MiB. On repeat, Canvas still measured about 82.5 MiB 26 seconds after
teardown. The screen saver was active at the final check. Neither the
extra memory nor recovery in a single run establishes a leak or its absence.
The WebGL2 run missed frame two on 12 moves. DOM had a 549 ms maximum
frame interval even though its p95 was better. Test longer sessions with
multiple alternating entries before deciding on memory budgets.

### Decision

Keep DOM for production. Test a bounded, direction-aware image preparation
policy against the current asynchronous Library grid before changing the
renderer. Use real request counts, discarded work, input latency and time
to correct artwork. The fixture uses 12 repeated sources and synthetic DOM
focus, not real Jellyfin paging or remote key dispatch. Three is a test
limit for three columns, not a universal concurrency recommendation.

WebGL2 is the stronger experimental graphics candidate for this workload,
but the short-run gain did not hold for sustained response p95. Require
repeatable gains with real panels, acceptable first entry, recovery after
context loss and stable memory before adopting a persistent surface.
See [future rendering trials](rendering-candidates.md) for framework options.

## Phase 43: Library decode hints

On the same TV, use TestUser, Home, Libraries and Movies. Keep the existing
cache. Wait 1.75 s after opening Movies. Focus index 0 and wait 450 ms.
Send 12 Down and 12 Up key pairs at each interval below. Sample the focused
image at the second animation callback and at the end of each step. Allow
450 ms between passes. Do not equate complete and positive naturalWidth
with a painted frame. The inspector dispatched keys, not a physical remote.

| Interval | Baseline key to second callback, median / p95 | Candidate median / p95 | Focused images incomplete at callback, baseline / candidate |
| --- | --- | --- | --- |
| 480 ms | 47 / 70 ms | 56 / 79 ms | 0 / 0 |
| 330 ms | 64 / 107 ms | 66 / 117 ms | 1 / 1 |
| 480 ms | 47 / 67 ms | 54 / 66 ms | 0 / 0 |

The Phase 38 build and Phase 43 candidate both completed 72 expected moves.
Neither had incomplete focused images at step end. Resource Timing showed
135 and 138 image entries respectively, each covering 42 distinct URLs.
All observed URLs occurred in the mounted grid. Entries do not count network
transfers reliably. Cache state and paging varied between builds.

A separate instrumented 480/330 ms run observed 77 grid decode calls,
three concurrent at most. Median completion took 46 ms and p95 took
102 ms. No promise rejected or finished with its image detached or source
changed. One Down did not advance focus at 330 ms. Do not attribute that
miss to the hints without a controlled repeat.

This was a historical experiment. The [matched follow-up](browse-motion.md#matched-controls)
found no consistent benefit from the additional decode queue. Phase 64
removed the queue and the build flag. The browser decodes the images
that the grid mounts. The [Library profile](../HELPERS.md#getlibrarygridprofile)
controls the rendering window and image layer hints separately from decoding.
