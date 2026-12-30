# Lightning shell: glass and cross-panel navigation

Keep Enact in production. The combined Lightning prototype reduced long
callback gaps on one webOS 25 TV. Focus usually arrived before the
artwork. A faster focus indication does not mean that the image was ready.

The [expanded panel lab](lightning-panels.md) now supports navigation
across the main views. It does not replace the production player.
See the [isolated retention test](#bounded-label-retention) and the
[expanded shell measurements](lightning-panels.md#expanded-shell-measurements).

## Original comparison

- The optimized Breezyfin development build used the Home and Library
  changes in `ec006f4`. The app ran in English, Elegant, Normal at
  1920 x 1080 with backdrop filters and animations enabled.
- The [shell](../scripts/benchmarks/lightning/shell.mjs) combines Home,
  a three-column Movies grid and read-only Details in one Blits app.
  The lab uses the same server and TestUser. The lab checks the order
  of Continue Watching and the first three movie IDs locally.
- The lab uses production [queries](../scripts/benchmarks/lightning/queries.mjs)
  for Home, Movies and item details. It reuses card presentation, page
  size, scroll calculations and auth header builders. The lab owns its
  temporary login. The lab does not read the app's saved accounts.
- The [grid](../scripts/benchmarks/lightning/shell-view.mjs) reuses 12
  components. Move each component wrapper with its image. A child at
  y=502 under a wrapper at y=-681 can disappear when the renderer culls
  the wrapper. Before the fix, the second page sometimes showed only the
  Movies heading. Five fresh browser runs and a 20-step TV reversal
  passed after the fix.
- [Details](../scripts/benchmarks/lightning/detail-model.mjs) reads the
  backdrop, logo, overview, metadata, stream counts and up to 40 actors.
  Five portraits share a window. A 540 ms slide links two sections.
  Back returns to the original row or grid card. The [request owner](../scripts/benchmarks/lightning/shell-data.mjs)
  rejects late responses after Back, replacement and sign-out.
- The original test omitted real selectors, playback, watch-state changes, full
  library menus, filtering, related titles, most header actions,
  accessibility and localization. The shell retains its Movies pages
  across visits. The app rebuilds more view state. The results compare
  the implemented experiences, not isolated framework speed.

## Glass

[Apple's material guidance](https://developer.apple.com/videos/play/wwdc2025/219/)
informed the edge treatment. The lab does not use SwiftUI or reproduce
Apple's implementation. [Blits](../scripts/benchmarks/lightning/home-view.mjs)
draws the catalog into one render texture. The [lens](../scripts/benchmarks/lightning/lens.mjs)
uses rounded control bounds, a center sample and six symmetric sample
pairs. The lens bends the sampling position near the rim, adjusts the
tint for background luminance and adds a directional highlight. Labels
and icons render above the lens. The cast section and section transition
use a plain scene, so hidden buttons cannot leave a lens behind.

The Appearance button switches between the original 25-sample toolbar
and the 13-sample lens with four circular controls. The inspector can
call `setStyle('reference')` or `setStyle('lens')` on
`window.lightningLab`. The style switch affects the toolbar. Details uses
the lens in both cases. `setGlass('live')` keeps the effect active.
`setGlass('static')` retains tint and edges without the blur.
`setGlass('adaptive')` restores live sampling 580 ms after movement.

| Rapid vertical Home, two 16-step passes per mode | Callback FPS min / avg / max | Gap p95 / max (ms) |
| --- | ---: | ---: |
| Original live toolbar | 44 / 54.5 / 60 | 28.5 / 54.0 |
| Live lens | 44 / 54.2 / 60 | 29.5 / 45.3 |
| Lens, tint only | 43 / 53.8 / 60 | 29.0 / 64.7 |
| Adaptive lens | 47 / 55.8 / 60 | 27.4 / 38.5 |

The test alternated styles in forward and reverse order. All 128 inputs
reached the target. All 64 card endpoints had a ready texture. A
separate live-lens horizontal test passed all 64 steps. The small
differences do not establish a shader winner. The [Home-only results](lightning-home.md)
do not predict the cost of the combined scene.

### Browser contrast check

The original TV comparison used the first lens. A later browser test
found two defects with a white poster behind the toolbar. The page title
had no dark backing. The shadow for one circular control could cover
the left edge of the next control.

The revised lens adds a soft fade under the heading. Adjacent controls
split overlapping shadow regions at the midpoint. The lens also reduces
the contribution from very bright artwork. The reference style and input
targets did not change. The [smoke test](../scripts/benchmarks/lightning/shell-smoke.mjs)
samples the composited output beside the title and inside each icon on
a white card. The test failed on the original lens and passed with the
revision in live and tint-only modes. A pixel sample does not certify
contrast. See the [TV comparison of the revised shell](#tv-comparison-of-the-revised-shell).

## Cross-panel results

The first route ran four cycles of four rows down and back at a target
interval of 200 ms. The second ran three cycles of ten rows down and
back at 160 ms. Both included Libraries, Movies, opening the same movie,
Audio, Subtitle, Play focus, Cast, Overview, Back and Home. The test
never activated Play. The lab used adaptive lens and a 36-entry pool.
The test discarded a trial interrupted by the TV screen saver.

| Route | Callback FPS min / avg / max | Gap p95 / max (ms) | Gaps >100 ms | Renderer PSS median / peak (MiB) |
| --- | ---: | ---: | ---: | ---: |
| Four rows, Breezyfin | 5 / 28.0 / 60 | 125.1 / 314.9 | 96 | 78.7 / 93.2 |
| Four rows, Lightning | 21 / 57.3 / 62 | 25.1 / 224.5 | 3 | 78.6 / 116.8 |
| Ten rows, Breezyfin | 5 / 28.9 / 59 | 116.7 / 365.7 | 78 | 74.8 / 86.4 |
| Ten rows, Lightning | 46 / 57.3 / 62 | 27.1 / 77.3 | 0 | 88.2 / 120.2 |

All 169 checkpoints per app retained the expected state and passed the
end-of-step image check where applicable. The table shows the time from
input to the first observation of the target state and its image. Both
columns use medians from the ten-row route. Each transition occurred
three times. Each grid direction had 30 samples.

| Step | Breezyfin state / image (ms) | Lightning state / image (ms) |
| --- | ---: | ---: |
| Down one row | 17 / 17 | 28 / 126 |
| Up one row | 14 / 14 | 16 / 28 |
| Open Details | 674 / 674 | 67 / 425 |
| Move to Cast | 40 / 361 | 12 / 246 |
| Return to Movies | 253 / 266 | 17 / 89 |
| Return Home | 320 / 320 | 20 / 259 |

One Lightning Down image was ready only at the final check. The median
excludes that missing time. The first Lightning visit in the four-row
route took 1247 ms to show a ready backdrop. The prototype can improve
continuity while still showing placeholders.

The ten-row average includes long waits. The grid alone showed a
smaller difference. The table estimates which part of the route
contained each gap. It does not identify the cause of the gap.

| Ten-row route window | Mean callbacks/s, Breezyfin / Lightning | Gaps >100 ms, Breezyfin / Lightning |
| --- | ---: | ---: |
| Libraries through first card | 25.8 / 56.7 | 13 / 0 |
| Down and Up | 47.3 / 55.3 | 2 / 0 |
| Open Details through Play focus | 22.4 / 60.2 | 24 / 0 |
| Cast and Overview | 25.8 / 59.5 | 4 / 0 |
| Back to Movies and Home | 17.0 / 55.2 | 20 / 0 |
| Near a boundary | Not assigned | 15 / 0 |

For each cycle, start at `ranges[i][0]`. Add each step's rounded
`elapsed` time. Keep a callback interval in a window only when the
entire interval lies at least 150 ms inside both edges. Divide the
number of retained intervals by their combined duration in seconds.
The buffer accounts for rounding, checks and dispatch between steps.
Changing the buffer to 50 or 250 ms still placed only two long gaps
inside grid movement. Profile view entry and restoration separately
from poster scrolling before considering a renderer change.

The [driver](../scripts/benchmarks/lightning/transitions.mjs) measures
animation callbacks, not distinct displayed frames or video FPS. Rates
include fixed holds, scene loading and movement. Minima and maxima use
full rolling seconds. The average uses total callbacks over active time.
Callback jitter can produce more than 60 samples in a second.
The state sample checks DOM focus or the Lightning model. The image
sample checks a complete DOM image or a matching, loaded and renderable
texture. Neither proves presentation on the display. PSS covers only the
renderer process, sampled about once per second across each pass. Do
not add texture-manager estimates to PSS. Neither measures full GPU use.

## Artwork retention

The [artwork pool](../scripts/benchmarks/lightning/artwork.mjs) limits
compressed images by count and bytes. The renderer manages GPU resources
separately. The shell shares one pool across scenes. Distinct keys keep
Home, Movies, backdrop, logo and cast sizes separate. The experiment
held the 8 MiB pool limit, three concurrent requests and 96 MiB renderer
threshold constant. Changing an entry limit does not raise those limits.

On one signed-in shell, the ten-row route used 36, 84 and 36 entries,
in that order. The table excludes the first loop of each growing pool
from warm medians. Request counts include every loop. The return to 36
evicted old entries immediately. No pass triggered playback.

| Ceiling | Image requests per loop | Warm Down to ready p50 / p95 (ms) | Warm Details ready p50 (ms) | Callback FPS min / avg / max |
| --- | --- | ---: | ---: | ---: |
| 36 | 72, 65, 65 | 127 / 165 | 374 | 45 / 57.2 / 62 |
| 84 | 36, 0, 0, 0 | 72 / 123 | 216 | 50 / 58.1 / 61 |
| 36 again | 65, 65, 65 | 125 / 155 | 410 | 50 / 58.0 / 62 |

The larger pool held 72 entries (2.17 MiB) at each Home checkpoint.
The final short-budget pass missed one Down image at the 162 ms step
end. The table excludes that missing time. The larger pool removed
repeat image requests for this working set. A longer route can exceed
either limit. A decoded file is not proof of a renderable texture.

## One-row preload

The signed-in shell now starts with adaptive glass, an 84-entry pool
and one extra row above and below the Movies viewport. The shell
restores the standard margin when Movies closes. Sign-out disposes of
the pool and disables preload. The offline sample, standalone labs
and production app do not use the trial configuration. The earlier
measurements below used explicit overrides.

A synthetic desktop Chrome test ran the ten-row route four times with
an 84-entry pool. The preload sequence was off, on, on, off. The
Down-to-image median and p95 were 32 / 58 ms without preload and
8 / 18 ms with preload. All 40 Down images were ready at the final
check. The cumulative request count stayed at 53 after the first
pass. The TV measurements below supersede the desktop estimate.

## TV comparison of the revised shell

The [revised lens](../scripts/benchmarks/lightning/lens.mjs) and one-row
preload ran on the same webOS 25 TV in `d4299f1`. The installed lab script
matched the packaged script. Only the disposable lab signed in as TestUser.
The driver measured only foreground runs and did not start playback.

The driver used the adaptive lens on both grid routes. Each combination
in the table ran four complete loops. The target interval between grid
inputs was 160 ms for ten rows and 120 ms for twelve. Each route included
the return to row zero, Details, Cast and Home. The driver alternated
the preload order. The table excludes two larger-pool fills and a
second sign-in.

| Rows | Limit | Preload | Down focus / image p50 (ms) | Ready at first focus | Grid misses | Callback FPS min / avg / max |
| ---: | ---: | --- | ---: | ---: | ---: | ---: |
| 10 | 36 | Off | 32 / 127 | 4/40 | 0/80 | 45 / 57.0 / 61 |
| 10 | 36 | On | 30 / 30 | 39/40 | 0/80 | 33 / 55.5 / 61 |
| 10 | 84 | Off | 25 / 83 | 8/40 | 0/80 | 38 / 57.5 / 61 |
| 10 | 84 | On | 23 / 23 | 40/40 | 0/80 | 37 / 56.3 / 61 |
| 12 | 36 | Off | 29 / 114 | 4/48 | 13/96 | 41 / 56.4 / 62 |
| 12 | 36 | On | 27 / 66 | 15/48 | 0/96 | 34 / 54.2 / 62 |
| 12 | 84 | Off | 27 / 84 | 6/48 | 0/96 | 35 / 55.8 / 61 |
| 12 | 84 | On | 22 / 22 | 48/48 | 0/96 | 33 / 55.8 / 61 |

A grid miss means the focused image was not ready at the end of a Down
or Up step. The focus still reached the correct card. Image medians
exclude missing times. In the twelve-row test at 36 entries without
preload, only 31 of 48 Down steps had measured times. Five more passed
at the final check. Twelve missed the check. Compare miss counts as
well as medians.

The 36-entry runs include first visits. Excluding the first loop of each
route changed the Down image medians to 123 / 30 ms at ten rows and
117 / 66 ms at twelve rows (off / on). Later loops requested 65 or 77
images for ten or twelve rows respectively. With 84 entries, the table
uses warm repeats only. The pool retained 72 or 78 images (2.17 or
2.41 MiB) and made no repeat image requests. The two separate fill
loops used preload. The twelve-row fill still missed two Down images.
One-row preparation cannot guarantee a ready poster on a cold fetch.

A second lab sign-in reset the catalog and pool, not the TV process.
Both first visits started with 29 Home images and requested 72 more
in the ten-row loop. The first ten Down steps had a median ready
time of 139 ms without preload and 32 ms with preload. The first focus
check found one ready image without preload and ten with preload.
One visit per setting cannot establish cold-start performance.

The highest renderer PSS sample was 197 MiB. Shared memory varied
substantially. The samples do not isolate the memory cost per image
or establish a safe limit on older TVs.
These results motivated a longer test that exceeds the entry limit.

### Toolbar and Home

The driver rotated four toolbar modes and reversed their order. Each
mode ran eight 16-step vertical passes per pool size. The original
toolbar is a separate design, not the earlier version of the lens.

| Mode | 36 entries, callback FPS min / avg / max | 84 entries, callback FPS min / avg / max | Gap p95 in ms, 36 / 84 |
| --- | ---: | ---: | ---: |
| Original live toolbar | 42 / 55.1 / 61 | 46 / 55.6 / 60 | 28.5 / 27.7 |
| Revised live lens | 38 / 53.1 / 60 | 40 / 54.0 / 60 | 31.7 / 30.4 |
| Tint only | 41 / 53.7 / 60 | 42 / 55.0 / 61 | 30.8 / 29.5 |
| Adaptive lens | 41 / 53.9 / 61 | 42 / 54.7 / 60 | 30.8 / 30.4 |

All 1024 vertical targets passed. The driver found 254 of 256 card
textures ready with 36 entries and 253 of 256 with 84. No vertical
callback gap exceeded 100 ms. The larger pool made no more image
requests after the first pass. A pool hit does not guarantee a ready
texture. The results do not justify a change from adaptive to another
mode on performance alone.

Both horizontal runs passed 64 of 64 steps. Callback FPS was
55 / 59.0 / 60 with the live lens and 57 / 59.5 / 60 with adaptive
glass. In two separate probes the driver observed tint at 8 and 11 ms
and the live lens at 590 and 595 ms after input.

A separate WebGL test on the TV used synthetic white, striped and dark
textures. On white, the ratio between the nominal title color and the
sample at x=65 rose from 1.06:1 on the earlier lens to 6.73:1 on the
revised lens. The four circles had equal green-channel values at the
same left inset. The probe checks the shader, not the final composited
text or the physical display. Check legibility with the remote before
accepting the design.

## Sustained navigation beyond 84 entries

Phase 76 used the same TV and account. The installed script matched the
package. Each route went down 36 rows to index 108, reversed to index
zero and continued through Details, Cast and Home. The live catalog loaded
five pages. The synthetic catalog ends on page four. Neither test started
playback. The comparison excluded a block interrupted by the screen saver.

The first visit used the signed-in defaults. Home requested 29 images.
The first 160 ms route requested 180 more and evicted 125. All 72 grid
steps ended with the correct poster ready. The table excludes that visit
and a separate four-loop endurance block. Each 160 ms setting ran twice.
Each 120 ms setting ran three times. The driver varied preload order
within each pool size. The 84-entry block preceded the 36-entry block.

| Target ms | Limit | Preload | Image p50 Down / Up (ms) | Ready at first Down focus | Grid misses | Grid callbacks/s | Route FPS min / avg / max |
| ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 160 | 36 | Off | 128 / 118 | 5/72 | 0/144 | 48.4 | 33 / 53.3 / 61 |
| 160 | 36 | On | 32 / 29 | 70/72 | 0/144 | 38.3 | 30 / 47.4 / 62 |
| 160 | 84 | Off | 118 / 76 | 6/72 | 1/144 | 51.2 | 34 / 54.5 / 61 |
| 160 | 84 | On | 29 / 20 | 63/72 | 0/144 | 44.6 | 30 / 51.1 / 61 |
| 120 | 36 | Off | 122 / 109 | 3/108 | 43/216 | 44.8 | 31 / 51.6 / 61 |
| 120 | 36 | On | 63 / 68 | 26/108 | 16/216 | 38.9 | 28 / 48.7 / 61 |
| 120 | 84 | Off | 108 / 67 | 5/108 | 23/216 | 43.8 | 31 / 51.2 / 61 |
| 120 | 84 | On | 45 / 30 | 49/108 | 9/216 | 39.4 | 30 / 49.2 / 61 |

The grid rate uses complete intervals at least 150 ms inside the combined
Down and Up window. Route rates include holds. Image medians omit missing
timestamps. At 120 ms with 84 entries, the driver timed 95 of 108 Down
images with preload and 80 without. Compare final misses as well as time.

Each repeat with 84 entries requested and evicted 132 images. The 36-entry
pool requested and evicted 221. The larger pool reused 48 images before
the turn, compared with seven for the smaller pool. Preload changed
texture readiness, not request counts. The largest sampled pool held
3.01 MiB or less. The entry limit, not the 8 MiB byte limit, caused eviction.

After the controls, four consecutive 120 ms visits used 84 entries and
preload. Refilling the larger pool cost 173 requests. Each subsequent
visit cost 132. The driver recorded 6, 6, 4 and 8 late posters out of 72
steps per visit. Peak renderer PSS per visit was 188.5, 188.7, 180.1 and
184.7 MiB. The highest sample across all 25 routes was 196.4 MiB.
These samples do not establish long-term memory safety.

All 2075 state checks passed. The driver found 116 late posters in 1800
grid steps and no texture errors. The inspector recorded source binding
for 107 of the 116 misses. All 107 had the expected source attached.
The earlier nine misses had no binding check. Inspect texture loading
and renderability before increasing request concurrency. The data do
not distinguish decode, upload and renderer scheduling. Keep the trial
in the lab. Preload reduced late images but lowered movement rates.

## Texture preparation and eviction

Phase 77A used temporary inspector probes on the installed Phase 76 lab.
The comparison kept the TV, catalog check, adaptive glass, three concurrent
jobs and 84-entry pool unchanged. The direct path passed the original image
blob to Lightning instead of reading the object URL again. The handoff path also
used the renderer's bitmap options for validation and transferred the
result once. Both paths retained the normal loader for URLs created before
the probe started. The lab package does not include these probes.

Each repeat went down 36 rows and back. Each route requested and evicted 132
compressed images. The table excludes the first signed-in visit and the
separate upload traces. First focus counts Down moves only. Late counts
both directions at the end of the step. FPS measures animation callbacks,
not displayed frames. The route includes holds.

| Target ms | Path | Runs | Grid FPS | Ready at first focus | Late | Route FPS min / avg / max |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 120 | Current | 3 | 39.8 | 57/108 | 19/216 | 29 / 49.3 / 61 |
| 120 | Preload off | 3 | 44.3 | 13/108 | 20/216 | 29 / 51.6 / 61 |
| 120 | Direct blob | 3 | 40.9 | 69/108 | 1/216 | 29 / 49.8 / 62 |
| 120 | Bitmap handoff | 3 | 41.0 | 107/108 | 1/216 | 28 / 50.4 / 61 |
| 160 | Current | 3 | 44.0 | 105/108 | 0/216 | 32 / 50.6 / 61 |
| 160 | Preload off | 2 | 50.8 | 4/72 | 0/144 | 41 / 54.3 / 62 |
| 160 | Direct blob | 2 | 44.6 | 72/72 | 0/144 | 30 / 50.8 / 61 |
| 160 | Bitmap handoff | 3 | 47.7 | 108/108 | 0/216 | 31 / 52.9 / 62 |

At 120 ms, handoff changed Down from 37.4 to 37.1 callbacks/s and Up
from 42.4 to 45.2. The individual grid rates overlapped. The main gain
was earlier artwork, not faster movement into new rows. At 160 ms, Down
rose from 40.9 to 46.1 and Up from 47.3 to 49.2. These small samples
come from one TV.

At 120 ms the current path spent 66.9 ms validating a new image,
34.2 ms reading a local object URL, 34.9 ms preparing a renderer bitmap
and 17.7 ms waiting for upload submission. These are means of per-run
medians. Asynchronous operations overlap. Do not add the timings.
All six handoff runs reused 97 newly prepared images per grid. The peak
staged bitmap estimate was 961600 bytes, separate from the compressed
pool. The first signed-in visit used the current path and missed 19 of
72 posters. The comparison did not test handoff at cold sign-in.

In a separate 36-row trace, 164 uploads from observed image blobs took
245.6 ms in WebGL calls. The other 217 bitmap uploads took 14.8 ms.
The browser spent 6.1 ms in 331 texture deletions and 29.6 ms revoking
97 object URLs. These measurements exclude deferred GPU work. Three
13-row visits made no requests or pool evictions but still prepared
and uploaded 118 images. Compressed cache hits do not guarantee texture
residency.

All 2103 focus checks passed. No texture error occurred. Peak sampled
renderer PSS was 165 MiB. Keep preload and adaptive glass in the lab.
Test a bounded one-use handoff through the artwork pool and platform
adapter before changing defaults. Verify cold loads, cancellation, visual
quality and longer memory trends. Do not ship browser API overrides.

## Bitmap handoff

The combined shell now validates signed-in artwork with the renderer's
bitmap options. The [handoff](../scripts/benchmarks/lightning/bitmap-handoff.mjs)
keeps at most six waiting bitmaps and 8 MiB of estimated RGBA pixels.
This limit excludes the three in-flight jobs and renderer-owned textures.
The pool retains the original blob within the existing compressed budget.
The adapter transfers the bitmap once for an uncropped, premultiplied
request with the same source key. For a renderer-requested crop or another
request it uses the original blob. Failed preparation falls back to image validation.
Card recycling releases unused bitmaps. Eviction removes the blob reference.
Reset disposes the pool. Lightning owns each transferred bitmap.

On idle, signed-in Home, call `lightningLab.restartArtwork(false)` for the
original loader or `lightningLab.restartArtwork(true)` for handoff. Both
reset the artwork pool and Movies pagination but reuse authenticated Home
rows. Neither clears browser or server caches. The next sign-in enables
handoff again. Use `lightningLab.bitmapStats()` at checkpoints. The result
must be null on sign-out or with handoff off. With handoff on, verify
`prepared === transferred + discarded + waiting`. Check first focus and
end-of-step readiness separately.

Phase 77B ran eight 36-row round trips at 120 ms per move on webOS 25.
The first block tested handoff then the original loader. The second
reversed the order. Each pair included one initial fill and one repeat.
One attempt stopped before navigation when the screen saver appeared.
The original loader had a second memory sampler during part of the
second block. The test did not start playback.

| Path | Grid FPS | Route FPS min / avg / max | Ready at first Down focus | Late posters | Peak renderer PSS |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 40.5 | 26 / 49.2 / 61 | 40/144 | 53/288 | 187.6 MiB |
| Handoff | 42.2 | 29 / 50.7 / 62 | 144/144 | 0/288 | 166.2 MiB |

The initial authenticated handoff load reached the focused Home poster
in about 533 ms and prepared 29 sources in 1053 ms from observed Home
loading. Four dedicated empty-pool starts per path reduced the median
time to the first poster from 215 to 92.5 ms and to all sources from
911.5 to 547.5 ms. The latter runs reused Home metadata. Waiting
bitmaps peaked at 8294400 estimated bytes. The sample order and shared
process prevent a conclusion about memory savings or long-term growth.
Keep handoff in the lab pending physical checks and longer runs.

## Phase 77C: Movies row costs

The installed Phase 77B lab ran 75 passes on one webOS 25 TV. Each
pass entered Movies from Home and sent 72 synthetic directional inputs.
All 5400 steps reached the expected index and scroll target. The focused
poster was ready at the end of every step. The test did not start playback.

The table excludes probes, the first visit and passes that refilled
the pool after a capacity change. A short loop moves down 12 rows and
back three times. A long loop moves down 36 rows and back once. The
long repeats made 90 artwork requests per pass. The route did not enter
Details. Do not compare the rates directly with Phase 77B.

| Movement | Target ms | Runs | Grid FPS min / avg / max | p95 gap ms | Ready at first focus |
| --- | ---: | ---: | ---: | ---: | ---: |
| Two rows, no recycling | 120 | 2 | 58 / 60.0 / 61 | 21.4 | 144/144 |
| Short, no new requests | 120 | 3 | 37 / 54.9 / 61 | 29.4 | 216/216 |
| Short, 36 entries | 120 | 2 | 33 / 49.6 / 60 | 34.7 | 144/144 |
| Long, 84 entries | 120 | 5 | 29 / 43.1 / 61 | 38.5 | 359/360 |
| Long, preload off | 120 | 2 | 31 / 50.8 / 61 | 33.9 | 2/144 |
| Long, 84 entries | 160 | 2 | 38 / 51.1 / 61 | 33.0 | 144/144 |

FPS measures animation callbacks during movement, not displayed frames.
The mean excludes the first and last 150 ms. The range uses one-second
windows at 100 ms intervals. First focus counts both directions.
Readiness requires a matching, loaded and renderable poster.

On the five long 120 ms repeats, 185 row changes needed no new requests.
Median key dispatch took 1.6 ms. For the 145 row changes that started
three requests, the median rose to 10.6 ms. The median time to the first
focus callback rose from 9.7 to 21.6 ms. A request does not prove a
network transfer. A short trace with no requests still uploaded 49 images.

Separate probes showed 162 card-window evaluations per long repeat:
72 moves and 90 artwork completions. On three-request steps the median
first text upload started at 30 ms, the first completion refresh at 59 ms
and the first image upload at 72 ms. For consecutive three-request
steps a prior image upload shared the next key's callback interval
43/108 times at 120 ms and 1/54 times at 160 ms. The probes timed browser
calls, not GPU completion. The overlap does not establish causality.

Temporary label controls kept the original artwork and item identities.
At 120 ms the normal labels averaged
42.6 callbacks/s with display copies. A separate comparison used only
passes that started with at least 94 MiB of renderer texture memory.
In those passes normal labels averaged 44.8, fixed titles 47.2 and
fixed years 47.1. A cached short loop rose from 55.4 to 58.7 without
labels. These controls do not represent acceptable UI changes.

Keep one-row preload, adaptive glass and bitmap handoff. Test request
scheduling separately from slot-specific artwork updates and bounded
text reuse. Compare first focus, end-of-step readiness, frame gaps and
memory. Keep the same input cadence and visible labels.

## Movies update controls

The shell enables three independent experiments in signed-in grids.
Use `lightningLab.setMovieOptions({defer: true, slots: true, layout: true})`
on idle Home. Supply all three booleans. Check the return value.
Set all three to false for the original loading and rendering policy.
Sign-out and artwork restart restore the defaults. These controls do not
write settings or change the Enact app.

- `defer`: the [artwork pool](../scripts/benchmarks/lightning/artwork.mjs)
  updates the wanted set and cancels obsolete requests during input.
  It can start the focused request immediately. One task starts the
  remaining jobs from the latest window. Entry, page arrivals and non-grid
  routes use the immediate path. The limit stays at three active jobs.
- `slots`: the [grid](../scripts/benchmarks/lightning/grid-browser.mjs)
  resolves each completed poster ID against the current 12 slots.
  Only the matching slot receives the new source. Input and page arrivals
  still evaluate the window. Leaving the grid clears the slot map.
- `layout`: the [text adapter](../scripts/benchmarks/lightning/movie-text.mjs)
  reuses up to 192 layout results for plain system-font labels of at most
  160 code units. The renderer key includes the text, font, wrapping and
  size constraints. The adapter does not store bitmaps. Lightning still
  owns rasterization and texture eviction. Disabling reuse, renderer
  cache cleanup and sign-out clear the retained layouts.

Read `lightningLab.movieStats()` before and after navigation. Compare
the changes in `windows`, `updates`, `text.hits` and `text.misses`.
Window and slot counters start again on Movies entry. A layout hit does
not prove a resident GPU texture. Keep the 96 MiB renderer limit, one-row
preload, adaptive glass and bitmap handoff constant.

## Phases 77D to 77F: Movies updates

One webOS 25 TV completed 67 passes on the same test account. All 4824
synthetic inputs reached the expected grid position. The focused poster
was ready at the end of every step. The test did not start playback.

The table compares the original policy and all three changes in the
same build. Each listed pass moved down 36 rows and back. The target
interval is in milliseconds. Use the Phase 77C callback and readiness
definitions.
Reset passes restarted the artwork pool and pagination, not the browser
cache. The table excludes the first visit, capacity changes, shorter
loops and instrumented traces. On the first visit with the combined
changes, 68/72 posters were ready at first focus.

| Policy | Target ms | Runs | Grid FPS min / avg / max | p95 gap ms | Ready at first focus |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 120 | 12 | 29 / 44.6 / 61 | 37.9 | 863/864 |
| Combined | 120 | 11 | 30 / 44.7 / 61 | 37.6 | 791/792 |
| Original | 160 | 4 | 35 / 51.3 / 61 | 33.1 | 288/288 |
| Combined | 160 | 4 | 37 / 51.4 / 61 | 32.9 | 288/288 |
| Original, reset | 120 | 3 | 30 / 40.7 / 61 | 39.5 | 216/216 |
| Combined, reset | 120 | 3 | 30 / 41.8 / 61 | 39.2 | 213/216 |

On long 120 ms repeats, the median dispatch time for row changes with
three requests fell from 10.3 to 1.5 ms. The median time to the first
focus callback on those steps changed from 21.1 to 21.6 ms. Deferred work
still runs on the main thread. The measurements do not show a sustained
frame rate gain or establish physical remote latency.

Four separate traces per policy showed 162 window evaluations per pass
with the original policy. The combined policy used 72 evaluations and
90 slot updates. Mean text measurements fell from 1603 to 435. Both
paths still averaged about 188 label rasterizations and 138 image
uploads per pass. One trace with no text measurements still produced
173 label bitmaps and 131 image uploads.

Across all passes the cache reached 147 layouts. Renderer process PSS
peaked at 105.8 MiB across 229 samples in two mixed runs. The samples
do not isolate memory by policy or measure GPU usage.

Keep these controls in the lab. Compare texture reuse and upload timing
under the same memory limit before changing the rendering architecture.

## Bounded label retention

Phase 77G identified repeated text rasterization after the renderer
released textures. Reusing the layout alone did not prevent that work.
Phase 77H adds [label retention](../scripts/benchmarks/lightning/label-retention.mjs)
for loaded grid titles, secondary labels and badges. The shell can protect
up to 192 textures or 4 MiB of reported allocation, whichever limit comes
first. Shared textures count once. The shell removes protection from the
least recently used entry first. The shell does not copy the pixels.

The renderer still owns the textures. The protection uses part of the
existing budget. The 96 MiB cleanup threshold is not a hard memory cap.
Leaving a grid, suspending the lab or signing out releases the protection.
After a failed critical cleanup, the shell requests a new frame without
protection. After context loss, the shell does not request another frame.
Neither event permits more retention until the next grid visit.

On idle, signed-in Home, call `lightningLab.setLabelRetention(false)` for
the control or `lightningLab.setLabelRetention(true)` for the default.
Check the return value. Use `lightningLab.labelStats()` to compare current
entries and bytes, visit peaks, capacity evictions (`releases`) and the
fallback reason. The peaks and reason reset on entry. The feature does
not retain poster textures or change the artwork or upload limits.

### Retention measurements

The isolated webOS 25 build used TestUser, adaptive glass, one-row preload
and 84 artwork entries. Each pass moved Down and then Up at 120 ms per
move. The 36-row blocks used both orders, BAAB and ABBA. The 96-row
block used ABBA. A means off. B means on. The comparison excludes first
loads and an interrupted block. Measure callback gaps during motion,
not the time spent waiting on Home. These rates are not displayed FPS.

| Rows per direction | Retention | Passes | Callbacks/s min / mean / max | Down / Up mean | Gap p95 / max (ms) |
| --- | --- | ---: | --- | --- | --- |
| 36 | Off | 4 | 29 / 43.8 / 61 | 40.5 / 47.3 | 38.0 / 62.2 |
| 36 | On | 4 | 29 / 46.6 / 61 | 41.6 / 51.7 | 36.2 / 78.4 |
| 96 | Off | 2 | 28 / 36.6 / 61 | 35.4 / 37.7 | 41.2 / 78.7 |
| 96 | On | 2 | 28 / 37.8 / 61 | 36.6 / 38.9 | 40.5 / 75.9 |

Both settings met the poster deadline on all 1,344 warm moves. The
36-row runs requested 90 images per pass. The 96-row runs requested
450. The first 96-row pass loaded more pages and missed four of 192
deadlines with retention on. Do not compare it with a warm return.
The longest warm gap increased on the shorter route. The feature does
not eliminate stalls.

The long pass retained at most 177 labels and 4,194,255 bytes. It
released up to 369 protections per pass to stay within the limits.
No failed cleanup occurred. The renderer can exceed its cleanup threshold
before cleanup runs. These samples do not measure total GPU memory.

Separate instrumented passes measured 444 text rasterizations without
retention and 219 with retention. Repeat rasterizations within the same
pass fell from 157 to zero. Rasterizations after eviction fell from
233 to 22. These counts include two 36-row round trips per setting.

On the 74 row shifts per setting with no new requests, the median
time in the texture processing routine fell from 4.5 to 1.1 ms per move.
On the 58 shifts per setting with three new image requests, the median
stayed at 7.5 ms. Each move includes all processing batches in that
input interval. All 465 batches returned with an empty upload queue.
The times do not include deferred GPU work. Compare the
[artwork turnover](lightning-panels.md#artwork-turnover) on the expanded
build before changing the upload budget.

Keep the feature on in the lab. Do not infer a production renderer
decision from this test.

### Replay label retention

The [retention driver](../scripts/benchmarks/lightning/retention-journey.mjs)
tests the Lightning grid only. It does not change the limits of the
cross-app comparison. Use the paths in [Repeat the comparison](#repeat-the-comparison).
Keep the driver outside the app directory.

```sh
dir=scripts/benchmarks/lightning
"$lab/node_modules/.bin/esbuild" "$dir/retention-journey.mjs" --bundle --target=chrome87 --format=iife --global-name=LabelCheck --outfile="$lab/retention.js"
node "$dir/shell-smoke.mjs" "$PLAYWRIGHT_CORE" "$CHROME" "$lab/app/index.html" --retention="$lab/retention.js"
```

The synthetic server uses distinct titles and returns 400-pixel grid
images. Add `--pressure` to test a server that returns 960-pixel
images instead. The stress check expects `criticalCleanupFailed`,
zero protected labels after the event and recovery on the next visit.
Before the recovery visit, the test trims the artwork pool to 36 entries,
restores the 84-entry limit and checks that the renderer still reports
the fallback. Changing the server response alone leaves oversized
images in the pool.
If cleanup can keep up on a different device, report that the stress
test did not trigger the fallback. Keep the pressure test off the TV.

In the authorized test inspector, use the [Home order](lightning-home.md#procedure)
as `home` and the first three Movies order value as `expected`. Keep both
values local. Start on card zero in the first Home row. Movies must also
start at zero. Use the default lab options. Load the separate driver and
run one round trip at a time:

```js
await LabelCheck.retentionJourney({home, expected, enabled: true, depth: 96, pace: 120});
```

Use 36 or 96 rows per direction and a pace of 120 or 160 ms. Use at
least 112 or 292 films respectively. Alternate `enabled` in both orders.
The driver reports the first callback with focus and the first one with
the current poster. The `late` field uses a separate check at the end of
the input interval. Compare the request count difference between
`before` and `end`. Use the change in `bitmap.direct` to count renderer
decodes from retained blobs. An entry hit does not prove that the GPU
still has the texture. Verify that `after` reports no protected labels
or pending poster bindings. Home can keep waiting bitmaps within the
six-image and 8 MiB limits. Sign-out must release the pool.

The driver restores the previous retention setting on successful return.
After an interruption, stop. Check the focus, setting and catalog before
restarting. Do not mix an interrupted pass or a fallback with warm runs.
The driver's `fps` includes the full motion interval. For the recorded
Movies means and gaps, use complete callback intervals outside the
first and last 150 ms. For the minimum and maximum, count callbacks in
one-second windows at 100 ms intervals. Record the worst gap separately.

## Artwork turnover

These controls affect only the standalone lab. They do not change saved
settings. Start on idle, authenticated Home. Pass all three booleans:

```js
lightningLab.restartArtwork(true, {handles: true, crop: true, schedule: true});
```

The call returns `false` on an invalid option, a busy route or an open
dialog. Wait for Home artwork before entering Movies. Use
`lightningLab.restartArtwork(true)` to return to the reference handoff. The first
argument controls bitmap handoff, not caching. Each restart clears the
pool and pagination, not the browser or server cache.

- `handles`: The [pool](../scripts/benchmarks/lightning/artwork.mjs)
  assigns a unique in-memory key after successful preparation. The
  adapter can use the original blob for a reload. A failed preparation
  still uses a real object URL for validation. Eviction or sign-out
  invalidates the key. `state().art.keys` counts issued keys, not live
  textures. Check `bitmapStats().sources` against the pool entry count.
- `crop`: For a grid portrait at most 400 pixels wide, the
  [cropper](../scripts/benchmarks/lightning/poster-crop.mjs) copies the
  center rows for the 566 by 318 cover area. It keeps a sampling margin
  and removes the same number of rows from each side. Each transfer owns
  its bitmap. A failed transfer disables cropping for that pool and keeps
  the original. Home, Details and explicit renderer crops do not use
  this path. `bitmapStats().crop.saved` estimates cumulative RGBA bytes
  removed, not memory released or time saved.
- `schedule`: With preload and direct slot updates, the
  [scheduler](../scripts/benchmarks/lightning/poster-schedule.mjs) binds
  the first new background poster immediately. It admits one more per
  animation callback. Initial, visible and focused-column images bypass
  the queue. A reused slot must drop the old request. After settling,
  `movieStats().schedule.pending` must be zero. The renderer still owns
  GPU upload timing.

Run the shell smoke test with `--artwork`. It compares synthetic odd and
even portrait heights before and after recycling. A forced transfer failure
must preserve the full posters without additional requests. Repeat the
[retention route](#replay-label-retention) with each policy. Separate
initial page loads, warm repeats and instrumented traces. Compare the
same catalog, pace, glass mode, preload and label limits. Record focused
artwork at the first callback and at the end of the input interval.

### TV results: Phases 87 and 88

Keep the reference settings. No candidate showed a repeatable reduction
in long gaps without a tradeoff. The lab tests do not change the Enact app.

The comparison used TestUser on one webOS 25 TV, at 1920 by 1080 on
30 December 2026. The installed script SHA-256 was
`b8d4a30645a425b09d4e2ac1e31bafb1e114536808c9e310ce77119493a77ae0`.
The previous IPK averaged 34.13 callback FPS over two warm passes. The
new build ran all eight policies. The reference used the same build with
all three switches off. It ran first and last. The grid used adaptive
glass, one-row preload, label retention and the 84-entry pool.

The table covers repeat visits with 11 pages already loaded. Each
pass moved 96 rows down and back at a target of 120 ms
per input. Each pass made 450 requests and evicted 450 pool entries.
The comparison excludes initial page loads, interrupted passes and
detailed probes. The minimum and maximum count callbacks in sliding
one-second windows. The average and gap metrics omit the first and last
150 ms. Long gaps exceed 50 ms. First focus counts the steps where the
current poster was ready on the first callback with focus. Reloads count
extra decodes from retained blobs per pass.

| Policy | Passes | FPS min / avg / max | Gap p95 (ms) | Long gaps per 1000 | First focus | Reloads |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| Reference | 3 | 25 / 34.02 / 61 | 45.4 | 19.1 | 550/576 | 44.0 |
| Keys | 3 | 26 / 33.93 / 60 | 45.5 | 20.4 | 559/576 | 44.0 |
| Crop | 2 | 24 / 31.25 / 59 | 49.4 | 44.5 | 372/384 | 56.0 |
| Schedule | 2 | 25 / 33.06 / 60 | 47.7 | 30.7 | 351/384 | 47.5 |
| Keys + crop | 2 | 24 / 31.38 / 57 | 49.9 | 48.4 | 378/384 | 55.0 |
| Keys + schedule | 2 | 26 / 34.33 / 61 | 45.0 | 22.6 | 373/384 | 46.5 |
| Crop + schedule | 2 | 25 / 31.76 / 61 | 48.0 | 31.4 | 372/384 | 57.5 |
| All three | 3 | 25 / 30.97 / 60 | 49.7 | 48.6 | 563/576 | 57.3 |

Across 58 completed candidate passes, all 9216 moves reached the expected
index and scroll target. The current poster was ready at first focus on
8845 moves and by the end of the interval on every move. These totals
include first loads, traces and shorter loops. No texture error, failed
image or label fallback occurred. Staging peaked at 5836800 bytes. The
pool and label budgets held. The lab released the queue and protected
labels on return to Home.

Separate 96-row traces explain why the defaults did not change:

- Keys avoided 450 object URL creations and revocations per pass. The
  warm reference and keys-only runs both averaged 44 extra decodes.
- Cropping reduced estimated RGBA uploads from about 452 MiB to
  176 MiB per pass. In the crop-only trace, the
  canvas copy and transfer took 922 ms in total. The upload calls took
  another 239 ms, compared with 883 to 888 ms for the full images on
  the reference path. No cropped policy improved warm callback FPS.
- Scheduling alone cut frames with at least three image uploads from
  77 and 100 in the reference traces to 29. Keys plus scheduling
  reduced the count to nine. Neither reduced the rate of long gaps.
  Bindings are not uploads. Lightning can batch them again.
- Renderer process PSS was sampled about once per second during parts
  of each visit. Reference peaks varied from 79 to 110 MiB. Cropped
  visits peaked at 65 to 73 MiB. The texture manager still approached
  96 MiB under every policy. A smaller upload does not prove a fixed
  reduction in memory use.

These are browser callbacks and renderer acknowledgements, not display
presentation times. The probe measured CPU submission time, not GPU
execution. Renderer process PSS and estimated texture bytes overlap.
Do not add them. Physical remote response, crop appearance and pointer
takeover still need a visual check before any default change.

## Repeat the comparison

1. Follow the [build procedure](rendering-candidates.md#build-and-test)
   with `shell.mjs`, `--target=chrome87` and a fresh output directory.
   Keep the same licenses and notices. Only the lab IPK may use
   `com.breezyfin.lab.lightning`. Inspect the archive and verify the
   installed script hash before testing.
2. Run the synthetic browser test before TV installation. Set
   `PLAYWRIGHT_CORE` to an external `playwright-core/index.mjs` path and
   `CHROME` to a Chrome executable. The optional fourth argument must
   point to an existing empty screenshot directory.

```sh
node scripts/benchmarks/lightning/shell-smoke.mjs "$PLAYWRIGHT_CORE" "$CHROME" "$lab/app/index.html"
node scripts/benchmarks/lightning/shell-smoke.mjs "$PLAYWRIGHT_CORE" "$CHROME" "$lab/app/index.html" --legacy
node scripts/benchmarks/lightning/shell-smoke.mjs "$PLAYWRIGHT_CORE" "$CHROME" "$lab/app/index.html" --artwork
"$lab/node_modules/.bin/esbuild" scripts/benchmarks/lightning/comparison.mjs --bundle --target=chrome87 --format=iife --global-name=RouteCompare --outfile="$lab/compare.js"
node scripts/benchmarks/lightning/shell-smoke.mjs "$PLAYWRIGHT_CORE" "$CHROME" "$lab/app/index.html" --compare="$lab/compare.js"
```

The optional `--compare` test runs the ten-row comparison four times
with synthetic data. A 36-row reversal then checks page four and
eviction in both directions. The test injects the separate local driver
into the test page. Do not copy the driver to `$lab/app`.

3. Run the [comparison bundle](../scripts/benchmarks/lightning/comparison.mjs)
   only in an authorized test inspector. Do not include the bundle in
   either app package. Use English at 1920 x 1080 with TestUser. In
   Breezyfin, focus Continue Watching card 0. Supply a live account
   predicate that returns true only for TestUser. Run
   `await RouteCompare.compare({testUser, cycles: 4, depth: 4, pace: 200})`.
   Keep the first checkpoint's `order` number local. The driver uses that
   number to check the first three movie IDs. Do not export the number,
   session data, images or user-specific URLs.
4. Sign in through the lab's account icon. Verify
   `window.lightningLab.state()` reports `lightning-shell`, `connected`,
   TestUser, `drawn: true`, no pending artwork and no texture errors.
   Check the Continue Watching order as in the [Home procedure](lightning-home.md#procedure).
   Load the same comparison bundle in the lab inspector. Run
   `await RouteCompare.compare({expected, cycles: 4, depth: 4, pace: 200})`
   with the local order number as `expected`. Use `cycles: 3, depth: 10, pace: 160`
   for the deeper route in both apps. The first Movies card must have
   audio controls and a cast section. Stop on mismatched media or focus.
   The route selects the first movie explicitly and anchors Audio after
   Details opens. A prior Enact visit can restore a different section.
5. For the retention test, use `window.lightningLab.setRetention(36)`,
   then `84`, then `36` on idle Home. Check each return value. Compare
   the change in `art.requests`, not only the final count. Keep the budget
   fixed when comparing `window.lightningLab.setPreload(false)` with
   `true`. The latter extends only the Movies viewport by one row above
   and below. Verify index 30 and reverse after the second page loads.
   Repeat with `depth: 12, pace: 120`. Alternate the preload order.
   Report initial fills separately from loops with no new requests.
   For sustained navigation, use a library with at least 109 movies.
   Run `depth: 36, pace: 160` and repeat at `pace: 120`. Compare the
   starting pool, `turns` at index 108 and `checkpoints` at Home.
   For a late Movies poster, `bound` reports whether the node already
   had the expected source. `pending` counts all active preparations,
   not the requests for that poster alone.
   The driver permits at most 36 rows and 144 Down steps per call.
   Separate the initial fill from repeat visits with evictions.
6. Confirm focus and contrast with a physical remote. Test header, More,
   popups, a partially visible card, Back during loading, cast scrolling
   and a rapid reversal. Check a bright scene as well as dark artwork.
   Sign out with the account action or `await window.lightningLab.reset()`.
   Confirm offline sample data and no live pool. Restore the original
   launcher and screen state.

## Architecture and support

The material is feasible without a custom rendering engine. A shared
GLSL helper handles several shapes in one pass. Each new component
still needs geometry, focus and pointer hit testing, loading and
failure behavior. A color change is small. A translated, resizable
control with accessible semantics is more work. The lab tests two
material treatments, not complete Classic and Elegant theme parity.

Keep the production service boundary and existing playback policy.
A future client can use the pure presentation and decision helpers.
The lab has not established that React hooks, Spotlight, platform
workarounds or the native media element can move unchanged. Require
a real player-overlay comparison before any renderer decision for Player.

[LG's engine table](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine)
lists Chromium 87, 94, 108 and 120 for webOS 22 through 25.
[MDN's compatibility data](https://github.com/mdn/browser-compat-data/blob/main/api/AbortSignal.json)
lists `AbortSignal.any` from Chromium 116. The lab's
[request adapter](../scripts/benchmarks/lightning/request-compat.mjs)
uses request-scoped cancellation on older engines. The browser test
masks `randomUUID`, `AbortSignal.any`, `AbortSignal.timeout` and
`throwIfAborted`. Both browser configurations passed in current Chrome.
A syntax target and masked APIs cannot verify WebGL drivers, memory,
decode support or focus on older hardware. Only webOS 25 ran the shell.
Physical Magic Remote and appearance checks remain pending.
