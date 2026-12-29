# Phase 65: Library and Home rendering on webOS

Keep the [optimized Enact app](browse-motion.md). Lightning gave the
shortest Movies callback gaps, but the selected texture was ready less
often and the renderer used more process memory. The WebGL2 poster
layer eliminated long gaps after an upload change. It did not improve
Movies p95 over Breezyfin. All three final lab views had the same Home
p95. Profile the full Home panel before replacing its renderer.

## Results

One webOS 25 TV, Chromium 120, Elegant, 1920 x 1080. The installed
Breezyfin development build used `eb8b1ef` in Normal mode. Each build
received 272 separate Movies moves and 64 Continue Watching moves.
All 1,680 moves reached the expected index during key dispatch. All 60
passes reached the turn and returned to index 0 with artwork ready.
No pass started playback. The bitmap row is a superseded WebGL2 control.

### Movies

| View | Gap p95 / max (ms) | Gaps >100 ms | Dispatch p95 (ms) | Ready now / next (of 272) | Renderer PSS median / peak (MiB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Breezyfin | 35 / 135 | 3 | 17 | 272 / 272 | 60.1 / 67.1 |
| Hinted DOM | 28 / 177 | 6 | 3 | 233 / 265 | 28.1 / 38.4 |
| Lightning | 23 / 75 | 0 | 4 | 194 / 245 | 73.0 / 108.0 |
| WebGL2, direct | 36 / 75 | 0 | 3 | 184 / 261 | 48.7 / 51.5 |
| WebGL2, bitmap | 98 / 190 | 111 | 3 | 177 / 220 | 45.8 / 48.7 |

The two fastest passes requested 100 ms between key pairs. The table
reports the median actual spacing for each pass. It excludes the turn.
The lab tracks an artwork event or upload, not the time the viewer saw it.

| View | Spacing (ms) | Gap p95 (ms) | Ready next (of 64) |
| --- | ---: | ---: | ---: |
| Breezyfin | 102 / 102 | 51 | 64 |
| Hinted DOM | 101 / 101 | 35 | 63 |
| Lightning | 101 / 101 | 26 | 44 |
| WebGL2, direct | 121 / 104 | 37 | 53 |
| WebGL2, bitmap | 177 / 168 | 111 | 47 |

Slow timers gave the bitmap view more time to finish loading an image.
Do not infer equal input rates from equal input counts. The direct path
missed its 11 readiness checks at this cadence. The hinted DOM control
missed six of its seven checks during the longer 36-row pass instead.
The lab scrolls for 230 ms. A later key can change the target before the
previous movement finishes. The selection, scroll and artwork measures
must remain separate.

### Home

These results use the earlier Home scene. See the [glass Home comparison](lightning-home.md)
for the standalone Lightning scene and the optimized Breezyfin baseline.

| View | Gap p95 / max (ms) | Dispatch p95 (ms) | Renderer PSS median / peak (MiB) |
| --- | ---: | ---: | ---: |
| Breezyfin | 50 / 86 | 11 | 50.5 / 59.5 |
| Hinted DOM | 18 / 31 | 2 | 30.8 / 32.5 |
| Lightning | 18 / 32 | 3 | 55.6 / 61.0 |
| WebGL2, direct | 18 / 31 | 2 | 48.9 / 50.8 |
| WebGL2, bitmap | 21 / 66 | 2 | 44.8 / 47.2 |

All five views had artwork ready at both checks for all 64 moves. No
Home gap exceeded 100 ms. At 160 ms, Breezyfin had a 53 ms callback p95
and an 11 ms dispatch p95. The lab views do less work. Breezyfin had
10 Continue Watching cards and the lab had 12. Do not assign the full
difference to React, Spotlight or a specific CSS effect.

## WebGL2 changes

The [hybrid entry](../scripts/benchmarks/lightning/webgl2.mjs) keeps the
hinted DOM cards, labels, badges, toolbar and controls. One transparent
canvas draws the posters behind them. The [texture array](../scripts/benchmarks/lightning/poster-array.mjs)
stores 12 RGBA8 layers at 400 x 225 (4,320,000 bytes before driver costs).
One instanced draw positions the cards. The [loader](../scripts/benchmarks/lightning/poster-layer.mjs)
limits concurrent decodes to three. It keeps only the newest queued URL
per slot. It discards stale completions and restores current bindings
after context loss. The production app imports none of these modules.

The first version made a cropped ImageBitmap for every upload. On a
12-row pass at 240 ms, 60 bitmap operations had a median elapsed time of
50.1 ms. The median synchronous texture upload call took 0.8 ms. The
bitmap times include asynchronous waits. Do not add them as CPU time.

A second test changed only the upload path in the same live context.
Each pass used 12 Down and 12 Up at 160 ms. The order was direct, canvas,
bitmap, bitmap, canvas, direct. All six ended without GL or texture errors.

| Upload path | Gap p95, first / second (ms) | Gaps >100 ms, first / second |
| --- | ---: | ---: |
| Decoded image with unpack offsets | 36 / 34 | 0 / 0 |
| Reused 2D canvas | 72 / 74 | 1 / 3 |
| New cropped bitmap | 100 / 102 | 10 / 12 |

The final hybrid uses unpack offsets for an unscaled crop. It resets
the offsets after each upload. Only a resize requires a bitmap. None of
the 812 uploads across the two live routes needed a resize. A separate
TV pixel check covered 400 x 600, 640 x 225, 200 x 300 and 400 x 225
synthetic images. It checked the crop, orientation and transparent
exterior. The 200 x 300 case exercised the resize path. The check did
not read catalog image pixels. Browser tests also covered context loss
and recovery. The TV run did not force a context loss.

## Repeat the comparison

1. Use the [lab build procedure](rendering-candidates.md#build-and-test)
   and the [TestUser procedure](lightning-lab.md#live-tv-procedure).
   Use the same server and library throughout. Verify the app identity
   and installed script hash. The TV run used Breezyfin, hinted DOM,
   bitmap WebGL2, Lightning and direct WebGL2 in that order. The bitmap
   path is a diagnostic control, not a selectable backend.
2. Check the CSS viewport, canvas rectangle and drawing buffer. All
   applicable sizes must be 1920 x 1080. Blits uses `pixelRatio: 1`.
   The old ratio of 2 also enlarged the CSS canvas in the browser test.
   Do not pool the earlier Lightning results with these results.
   Enable [one-row preload](lightning-lab.md#one-row-preload) in Lightning.
3. Start on Movies index 0 in a three-column grid. Wait for the focused
   poster. The lab reported 516 titles and fetched five pages of 30
   during the route. The furthest turn was index 108. The lab views
   shared 12 card slots and a 36-entry artwork pool. The installed app
   used its normal query, image, scrolling and focus policies.
4. Use [matchedRoutes](../scripts/benchmarks/measure.mjs) in an authorized
   inspector. The helper reproduces the TV input schedule. Follow the
   [session and key guards](lightning-lab.md#measurement). Run one command
   per panel. Do not send playback or account commands.

   ```js
   // Lab: Movies, then Continue Watching after selecting Home.
   await matchedRoutes();
   await matchedRoutes({horizontal: true});

   // Breezyfin: use the active guard for the selected panel.
   await matchedRoutes({control: domControl({active, key})});
   await matchedRoutes({horizontal: true, control: domControl({active, key, row: 'Continue Watching'})});
   ```

5. Run Movies first. Each pair below gives the count in each direction
   and the interval in ms. Use Down then Up. For Continue Watching, use
   Right then Left on row zero. Both routes require at least nine cards
   on that Home row.
   - Movies: 12/480, 12/240, 16/160, 16/100, 36/160, 16/100, 16/160, 12/240.
   - Home: 8/330, 8/160, 8/160, 8/330.
6. Each pass waits 400 ms, starts callback sampling and waits 180 ms
   before input. The driver sends a keydown and keyup pair without
   waiting for the previous animation. It checks the destination after
   dispatch and at the end of the interval. It waits another 650 ms at
   the turn. It samples a separate 1100 ms tail after the last interval.
   Reject interrupted passes, missed turns, incorrect endpoints and
   changes to the account, theme, foreground app or route.
7. Record memory independently. Sign out of each lab build before
   replacing it. Return to the original launcher and screen state.

### Interpret the measurements

`matchedRoutes`, `roundTrip` and `measure` return an `fps` summary. These
are animation callbacks per second, not displayed frames or video FPS.
The benchmark counts callbacks before it rounds individual gaps. A pass
excludes the lead-in, the turn hold and the idle tail. The continuous
`measure` route has no hold. The separate `burst` probe does not add a
frame observer during input.

- Use `min` and `max` for full one-second windows, sampled every 100 ms
  and at each direction's end. Do not span turns. No full window means
  both fields are `null`. A full second with no callback counts as zero.
- To pool `avg` across passes, divide the sum of `callbacks` by the sum of
  `elapsedMs` and multiply by 1000. Do not average reciprocal intervals.
  Keep the p95, maximum gap and missed targets next to the rates.

- Gaps are rounded milliseconds between animation callbacks, including
  the lead and turn. Use nearest-rank p95 over pooled intervals. Do not
  average pass percentiles. The tail is separate. Only the bitmap path
  recorded tail gaps above 100 ms (two on Movies).
- Dispatch is the synchronous key-pair cost, not input-to-display latency.
  The app targets the focused DOM card. The lab targets the document.
- Ready means the focused app image completed with positive natural width
  and a matching current URL, or the lab acknowledged the active slot and
  URL. The lab uses an image load, texture event or submitted upload.
  Neither signal proves paint, opacity or viewport visibility. A missing
  signal does not prove a blank poster.
- Renderer proportional set size (PSS) comes from one matching process
  sampled about once per second. Assign each sample to the midpoint of
  its timestamp second. Include only samples during the callback window,
  not the tail. PSS does not account for all GPU or system memory.
- These are sequential runs on one TV, not randomized cold starts or a
  physical remote test. The lab does not reproduce the full app, and
  the panels do not have identical visual effects. The measurements do
  not establish display FPS, accessibility, playback or webOS 22 parity.

## Next decision

Instrument the installed Continue Watching row first. Separate synchronous
focus work, updates to other Home rows, scrolling, image changes and
surface effects. Change one variable at a time on the same build. Repeat
the 160 ms and 330 ms routes in both orders. Keep the existing artwork
and focus checks. Revisit a renderer change only after a full-panel trial
meets the [migration criteria](lightning-lab.md#next-comparison).
