# Lightning shell: glass and cross-panel navigation

Keep Enact in production. The combined Lightning prototype reduced long
callback gaps on one webOS 25 TV. Focus usually arrived before the
artwork. A faster focus indication does not mean that the image was ready.

## What ran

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
- The shell omits real selectors, playback, watch-state changes, full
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

The TV runs above and below used the first lens. A later browser test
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
contrast. Repeat the visual and timing checks on hardware.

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

The default pool limit remains 36 entries. The default viewport
does not preload extra rows. The optional switch extends only the
Movies viewport. The lab restores the standard margin on exit.

A synthetic desktop Chrome test ran the ten-row route four times with
an 84-entry pool. The preload sequence was off, on, on, off. The
Down-to-image median and p95 were 32 / 58 ms without preload and
8 / 18 ms with preload. All 40 Down images were ready at the final
check. The cumulative request count stayed at 53 after the first
pass. The desktop result does not establish a TV gain. Repeat the
comparison on hardware before changing either default.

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
"$lab/node_modules/.bin/esbuild" scripts/benchmarks/lightning/comparison.mjs --bundle --target=chrome87 --format=iife --global-name=RouteCompare --outfile="$lab/compare.js"
node scripts/benchmarks/lightning/shell-smoke.mjs "$PLAYWRIGHT_CORE" "$CHROME" "$lab/app/index.html" --compare="$lab/compare.js"
```

The optional `--compare` test runs the ten-row comparison four times
with synthetic data. The test injects the separate local driver into the
test page. Do not copy the driver to `$lab/app`.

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
