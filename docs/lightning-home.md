# Standalone Lightning Home

This experiment compares the English Elegant Home view with the optimized
Enact app. The lab runs separately. The normal app does not load Blits,
the shader code, the test session or the inspector controls.

The [combined shell](lightning-shell.md) reuses the Home view and adds
Movies, Media Details and a second glass implementation. The results below
apply to the Home-only entry, not to the combined shell.

## Scope

- [Entry point](../scripts/benchmarks/lightning/glass.mjs): use the
  [Lightning build procedure](rendering-candidates.md#build-and-test).
  Substitute `glass.mjs` for `lab.mjs`. Check the packaged script against
  the installed script. Each lab build replaces the same disposable app.
- [Catalog](../scripts/benchmarks/lightning/home-catalog.mjs): the production
  query builders request Continue Watching, Next Up, Recently Added, Latest
  Movies and Latest TV Shows. Each section has up to ten cards. A failed
  query does not hide other sections. The lab skips empty sections.
- [Scene](../scripts/benchmarks/lightning/home-scene.mjs): the lab uses the
  app's horizontal and vertical visibility helpers. It models the measured
  1920 x 1080 layout, not responsive or translated variants. More headings
  can adjust over 190 ms. Card focus cancels the adjustment and snaps.
- [View](../scripts/benchmarks/lightning/home-view.mjs): three recycled
  Blits rows show stills, titles, episode locators, progress and badges.
  The [controller](../scripts/benchmarks/lightning/home-browser.mjs) binds
  images through the lab's bounded artwork pool. It reuses 30 card slots.
  WebGL draws the interface. The server form is HTML. Canvas rasterizes
  small line icons once. The lab does not embed the Breezyfin DOM.
- [Glass](../scripts/benchmarks/lightning/home-shaders.mjs): a render texture
  holds the backdrop and rows. The shader samples this texture under the
  rounded toolbar. It approximates blur, edge distortion, tint, highlights,
  saturation and brightness. Text and controls render above the effect.
  The static control keeps the render texture and tint. It skips the live
  blur. Adaptive mode restores live glass 580 ms after a scroll request.

The live shader uses a center sample and six sets of four symmetric
samples. Their spread is 16.8 pixels per axis. In a separate desktop
Chrome check with synthetic stripes, the maximum adjacent red-channel
step below the labels was 3 levels with live glass, 12 with the static
tint and 3 with a comparable CSS blur. The live sample was brighter
than the CSS control. The comparison checks the effect, not pixel parity
with Breezyfin's SVG filter or physical TV output.

## Procedure

1. Open the account icon in the lab. Enter the Jellyfin server address.
   Use Quick Connect as TestUser. Check `window.lightningLab.state()` for
   `renderer: 'lightning-glass'`, `phase: 'connected'`, `rtt: true`, five rows
   and a ten-item first row. Do not record the pairing code or server data.
   Card and More actions must show a read-only preview. Back closes the
   preview. Back from a card signs out. Other tabs do not open full panels.
2. Use the same user, server and 1920 x 1080 viewport in Breezyfin. Use
   Elegant with animations and backdrop filters on. Start at the first
   Continue Watching card. Verify that the order matches. For a local
   non-identifying comparison, compute a rolling 32-bit value over the
   ordered item IDs joined with `|`: start at zero and set
   `n = (Math.imul(n, 31) + c.charCodeAt(0)) | 0` for each character.
   Pass the value to `window.lightningLab.matchesOrder(n)`. Discard the
   value and identifiers. A match checks order, not artwork pixel identity.
3. Wait for the focused image and backdrop, no pending requests and no
   texture errors. Use the [matched horizontal route](renderer-comparison.md#repeat-the-comparison)
   twice per app. Each run has four passes of eight Right and eight Left
   presses, at 330, 160, 160 and 330 ms. Hold at the turn for 650 ms.
   Sample the idle tail separately. Record the immediate index, the next
   index and whether the correct image is ready. Inspect the render
   transform against the target, not only the requested position.
4. For vertical navigation, alternate More and the selected card on each
   row. Send eight Down and eight Up presses. Repeat once at about 450 ms
   per key and three consecutive times at about 160 ms. Check the focus
   target and artwork before each new input. The first card must regain
   focus. The deliberate scroll offsets in CSS pixels were
   `0,301,422,878,999,1454,1575,2031,2031,1855,1855,1279,1279,639,639,0`.
5. For each direction and pace, run one round trip per mode in this
   order: adaptive, live, static, static, live, adaptive. Allow the effect
   to settle after each pass. Use `window.lightningLab.setGlass(mode)`.
   For Breezyfin, leave the default unchanged for adaptive. The inspector
   can remove the panel's motion attribute on changes for live or hold
   `data-bf-browse-motion="on"` on its parent for static. Disconnect the
   observer and remove only test attributes after each pass. Do not write
   settings. Exclude interrupted routes. Restore adaptive mode.
6. Verify pointer focus and Back on More and a card. Check the physical
   remote and compare the visual effect during a scroll before adoption.
   Use `await window.lightningLab.reset()` to sign out. Verify the offline
   sample view and return the TV to its original state.

## Results

The webOS 25 TV ran Chromium 120. The Blits 2.18.0 / Lightning Renderer
3.14.0 canvas reported WebGL 1.0, not WebGL2. The viewport, CSS canvas
bounds and drawing buffer were 1920 x 1080. The comparison used the
optimized Phase 67 development package, not the stable release. The
first-row order check passed. The inspector sent key pairs. These values
are nearest-rank percentiles of the measured animation callback gaps,
not displayed frames per second or physical input latency. The main
horizontal figures pool two runs per app and exclude the idle tails.

| Warm horizontal measure | Breezyfin | Lightning |
| --- | ---: | ---: |
| Correct immediate and next focus, image ready at next sample | 128/128 | 128/128 |
| Median gap | 17 ms | 17 ms |
| p95 gap, each run | 24 / 25 ms | 18 / 18 ms |
| Pooled p95 gap | 25 ms | 18 ms |
| Maximum gap | 129 ms | 41 ms |
| Gaps over 100 ms | 1 | 0 |
| p95 synchronous key dispatch | 11 ms | 2 ms |
| Median / peak renderer PSS | 41.9 / 48.0 MiB | 33.7 / 38.7 MiB |

Both apps had median key intervals of 161 and 332 ms. A warm image means
the DOM image completed or the matching Lightning texture loaded on a
renderable node. Neither signal proves that the panel presented the image.
Breezyfin handles real Spotlight focus and app routing. Lightning uses a
bounded scene and a smaller key handler. Dispatch includes the driver.
The first Lightning run had a 36 ms dispatch outlier. Neither horizontal
trace required a DOM layout pass. Lightning spent more time in script.

The table shows callback p95 in milliseconds. Each cell covers 32
presses per app. Each mode used two round trips at each pace.

| Movement | Breezyfin adaptive / live / static | Lightning adaptive / live / static |
| --- | ---: | ---: |
| Horizontal, 160 ms | 26 / 34 / 23 | 18 / 18 / 18 |
| Horizontal, 330 ms | 21 / 29 / 20 | 18 / 18 / 18 |
| Vertical, rapid | 31 / 41 / 26 | 19 / 20 / 19 |
| Vertical, deliberate | 29 / 34 / 21 | 19 / 19 / 19 |

All 640 horizontal and 512 vertical inputs in the matched set reached
their targets. This count includes the separate controls. Images were
ready at the end of each card step. The device entered the screen saver
during an earlier prototype run. No partial run contributes to these
results.

The fast matrix used two round trips per mode. The deliberate controls
used the same order. No measurement shows that live glass is free: the
static shader still uses a full-screen render texture. Horizontal
navigation moves most content below the toolbar. Vertical navigation
also moves artwork behind the glass.

The initial vertical route reached all 16 targets in both clients at a
median interval of 454 ms. Both reached all 48 rapid targets at median
intervals of 164 ms (Breezyfin) and 168 ms (Lightning). The rapid maximum
gap was higher in Lightning: 74 vs 53 ms. One earlier rapid trial used
a later first sample in Lightning. The last row's selected texture was
not ready at 197 ms in that trial. The matched repeat passed. Three
separate diagnostic visits had no pending requests and a bound image.
The first renderable samples arrived at 49, 94 and 67 ms. These visits
do not establish the cause of the earlier delay.

Renderer PSS samples cover the active passes at roughly one-second
intervals. They exclude other processes and cannot measure the whole
GPU budget. The Lightning texture manager reported about 67 to 73 MiB
during the vertical controls, including a 25 MiB baseline. Do not add
this estimate to PSS. The lab ended with 36 compressed cache entries,
29 of 29 wanted entries ready and no texture errors.

## Estimated callback FPS

The original traces stored millisecond-rounded gaps. The estimates below
rescale each timeline to the recorded pass duration. Horizontal passes
exclude the lead-in, the 650 ms turn hold and the tail. Vertical duration
uses the recorded step waits plus the 700 ms tail, then excludes that
tail from the rate. Each cell gives minimum / average / maximum. The
[window rules](renderer-comparison.md#interpret-the-measurements) use
full seconds for the extrema and all active time for the average.

| Route | Breezyfin | Lightning |
| --- | ---: | ---: |
| Horizontal, adaptive | 48 / 58.4 / 61 | 59 / 60.0 / 61 |
| Vertical, deliberate | 41 / 51.8 / 60 | 59 / 59.9 / 61 |
| Vertical, rapid | 50 / 57.7 / 60 | 56 / 59.7 / 61 |
| Rapid vertical control, adaptive | 39 / 53.7 / 60 | 59 / 60.2 / 61 |
| Rapid vertical control, live | 30 / 34.0 / 36 | 59 / 60.2 / 60 |
| Rapid vertical control, static | 56 / 59.1 / 61 | 58 / 60.2 / 62 |

These are estimates of callback delivery, not distinct displayed frames.
Timing jitter and rounding can put 61 or 62 callbacks in one window.
The average includes partial windows, so it can exceed a sampled maximum.
Using unscaled gaps changed the average by at most 0.8 callbacks per second
across these experiments. This comparison does not measure video decoding.

## Interpretation

Keep Enact in production. Lightning is a promising option for a future
browse scene with continuous glass. The main advantage was fewer long
callback gaps, not a change to the median. Visual customization moved
from CSS overrides to shader code, rasterized assets, positioning and
manual hit testing. The measured layout, approximate glass and simplified
focus path are not a full app replacement. Before a migration, compare
physical input and appearance, sustained artwork churn and total memory
on more than one device. The lab does not test playback, accessibility,
localization or navigation between production panels.
