# Future rendering trials

These are experiments, not supported replacements for the webOS app.
Keep the [artwork benchmark](artwork-rendering.md) separate from full
application comparisons. Use the existing DOM implementation as a control.
For live Jellyfin, Home, native video and matched DOM results, see the
[standalone Lightning Lab](lightning-lab.md). The [combined shell](lightning-shell.md)
compares three connected views, live lens effects and artwork retention.

| Candidate | Question to answer first |
| --- | --- |
| DOM with bounded image preparation | Can existing Enact grids improve artwork readiness without extra requests or slower focus? |
| Hybrid Canvas 2D or WebGL2 | Does an artwork layer improve actual panel response after accounting for upload, cleanup and context loss? |
| LightningJS + Blits | Can a TV-focused UI replace a complete browse panel while retaining pointer, 5-way, accessibility and native playback integration? |
| Flutter web | Can a packaged web build start and render at acceptable memory cost on the oldest supported TV browser? |
| PixiJS | Can a retained scene of sprites and text outperform the small WebGL2 fixture when cards change, without costly texture churn? |

Evaluate Flutter native separately from Flutter web. Require a demonstrated
installation path on an unrooted TV before treating a native option as a
replacement for the distributed web app. Record minimum webOS support,
package size, offline startup, licensing and dependency costs before porting
more than one panel.

For framework trials, use the same artwork, data, resolution and navigation
route. Include application startup, real remote input, Back restoration,
pagination, focus and selection identity, text and subtitle clarity, app
suspension, repeated panel entry and exit, and playback overlays. Report
time to correct artwork alongside input latency. Track retained process
memory and graphics resources separately. A synthetic frame-rate advantage
alone is insufficient to recommend migration.

## Phase 43: isolated renderer screening

The webOS 25 TV ran synthetic fixtures in temporary script-only sandboxed
frames over TestUser Home. The frames had no Jellyfin access. No framework
dependency or generated bundle ships with the app.

Use Blits 2.18.0 with its resolved Lightning Renderer 3.14.0. Select
[WebGL or Canvas](https://www.lightningjs.io/v3-docs/blits/essentials/settings.html)
and bind x and src on each Element. Use PixiJS 8.24.0 with a
[manually rendered application](https://pixijs.com/8.x/guides/components/application)
and WebGL sprites. Use translated image nodes as the DOM control.
Generate two sets of solid PNG cards with baked-in numbers. Move all cards
horizontally each animation callback. Alternate both sets together.
Use a 1344 x 864 CSS viewport and 1x canvas buffers. The browser controls
DOM raster scale. Discard 40 callbacks and sample the next 159 intervals.
Count drawing calls to check that the graphics cases submit work.

With 12 cards (300 x 240), change sources every 20 callbacks. All four
cases measured 16.7 ms median and 33.4 ms p95. For the stress test, use
48 cards (150 x 120) and change sources every five callbacks. Run in table
order and then in reverse.

| Stress case | Median A / B (ms) | p95 A / B (ms) | Intervals over 50 ms A / B |
| --- | --- | --- | --- |
| PixiJS WebGL | 16.8 / 16.7 | 33.4 / 33.4 | 2 / 0 |
| Blits Canvas | 33.3 / 16.7 | 33.4 / 33.4 | 0 / 0 |
| Blits WebGL | 33.3 / 16.7 | 33.4 / 33.4 | 0 / 3 |
| DOM src replacement | 33.4 / 33.4 | 100 / 83.4 | 60 / 60 |

PixiJS decoded all 96 images before the loop. Its setup took 946 to
1517 ms versus 511 to 638 ms for Blits and 396 to 443 ms for DOM.
Setup includes fixture creation and is not time to first correct paint.
A separate DOM pass swapped predecoded nodes instead of replacing src.
It recorded 20 intervals over 50 ms versus 36 for src replacement,
with p95 of 83.4 versus 100 ms. Neither policy represents normal paging.

Prioritize a Blits panel trial and a PixiJS artwork-only control. Match
pixel density, preparation budgets and initial content. Measure focus to
correct pixels with real text and a physical remote. Callback timing does
not verify frame presentation, correct textures or accessibility. Do not
infer a migration benefit from the stress case alone.

[Flutter web](https://docs.flutter.dev/platform-integration/web/renderers)
remains unmeasured. Test CanvasKit first and verify browser support before
including skwasm. Keep that toolchain outside the app.

## Phases 44 and 45: Movies Library on TV

The Phase 43 develop candidate ran under TestUser on the same TV with
Library decode hints enabled. The grid mounted 12 cards in three columns.
The fixture used 42 unique Movies items from the mounted grid. It kept the
400 x 225 JPEG copies, titles and years in TV memory only. Neither renderer
received server URLs or credentials. The sample had no status badges.

The [Blits prototype](../scripts/benchmarks/library/blits.mjs) and
[PixiJS prototype](../scripts/benchmarks/library/pixi.mjs) recycle 12 card
slots. Both use a simplified rectangular focus border, live text and a
1920 x 829 CSS viewport. PixiJS decodes the snapshot in batches of three
before starting. Blits binds images as slots change. These are isolated
inspector prototypes, not installable replacements for the app.

### Reproduce

Use the versions from Phase 43. Copy the three scene modules (including
[scene.mjs](../scripts/benchmarks/library/scene.mjs)) into a disposable
directory outside the app. In that directory only, run:

```sh
npm install --ignore-scripts --no-audit --no-fund @lightningjs/blits@2.18.0 pixi.js@8.24.0 esbuild@0.28.2
node_modules/.bin/esbuild blits.mjs pixi.mjs --bundle --target=chrome120 --minify --format=iife --outdir=out
```

Use an authorized inspector with TestUser on Movies at index 0. Check
the viewport and card geometry first. Grid top must be 251 CSS pixels
and row pitch must be 591. Use the exported function bodies from
[capture](../scripts/benchmarks/library/capture.mjs) and
[route](../scripts/benchmarks/library/route.mjs) in the inspected page.
Supply an active predicate that checks TestUser, document focus, Movies
and absence of playback. The key callback must dispatch bubbling and
cancelable keydown and keyup events to the focused card for each numeric
arrow code. Supply the trusted local bundle as a string, not a URL.

```js
const options = {grid: document.querySelector('#library-grid'), active, key};
const snapshot = await capture(options);
const run = overrides => route({...options, ...snapshot, ...overrides});
await run({});
await run({bundle: blitsSource, mode: 'webgl', follow: true, scale: 2});
await run({bundle: blitsSource, mode: 'canvas', follow: true, scale: 2});
await run({bundle: pixiSource, follow: true, scale: 2});
```

Keep snapshot variables inside a temporary function. Discard them after the
last pass. Do not persist or print the snapshot. Repeat at scale 1 in reverse
order. Use standalone true without follow for the independent directional
model. Reject inactive sessions, timeouts and identity mismatches. Restore
index 0 before restarting. Return to Home after testing.

### Results

Send 12 Down and 12 Up pairs at 480 ms intervals. The live DOM and hybrid
passes verify item IDs. In hybrid mode the DOM grid remains mounted at
opacity zero. The overlay follows the selected card position on animation
callbacks. The frame column measures host callback gaps, not presented
frames. Focus measures key dispatch to selection. Response measures dispatch
to two callbacks after selection. The hybrid response includes the message
bridge and two child callbacks. Setup measures overlay creation through
the first acknowledgement, not cold app launch or all artwork ready.

| Motion-following case | Setup ms | Focus p95 ms | Response median / p95 ms | Frame p95 ms | Gaps >100 ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Live DOM A | n/a | 17 | 53 / 68 | 115 | 21 |
| Live DOM B | n/a | 18 | 52 / 74 | 117 | 19 |
| Blits Canvas 2x | 568 | 18 | 93 / 170 | 58 | 2 |
| Blits WebGL 2x | 496 | 19 | 84 / 107 | 53 | 0 |
| PixiJS WebGL 2x | 1664 | 18 | 72 / 116 | 54 | 0 |
| PixiJS WebGL 1x | 1255 | 25 | 70 / 132 | 52 | 1 |
| Blits WebGL 1x | 517 | 17 | 72 / 110 | 51 | 0 |
| Blits Canvas 1x | 394 | 20 | 76 / 109 | 52 | 0 |

All reported passes completed 24 steps. A separate 1x standalone model
sent directions directly to the scene and snapped to the destination.
Blits WebGL and Canvas both recorded 30 ms frame p95. Response p95 was
68 and 72 ms respectively. The model omits Enact traversal and scrolling
animation. Do not treat those numbers as a full Blits application result.
The 1x hybrid snap cases recorded 34 ms (Blits WebGL) and 28 ms (PixiJS)
frame p95. One PixiJS smoke test timed out. The retry succeeded. Exclude
screen saver interruptions and investigate cold-start reliability before
adoption.

A separate readback check sampled initial focus and three Down/Up pairs
per backend at 1x. All 21 samples contained title and metadata pixels.
Mean absolute sampled red-channel error rounded to 0 or 1 against the
expected artwork after settling. This is not a sharpness or typography
check. Do not use readback timings as performance results.

### DOM controls and decision

Repeat the live route with one temporary change at a time. Restore the
original styles after each pass.

| Control | Frame p95 ms | Gaps >100 ms |
| --- | ---: | ---: |
| Entire grid at opacity zero | 23 | 0 |
| Hide grid images only | 66 | 2 |
| Square card and image wrapper corners | 81 | 10 |
| Retain outer radius, remove inner radius and clipping | 82 | 5 |

The controls suggest that visible artwork and clipping contribute to the
stalls. Each control ran once. Repeat the single-clip case in both themes
and all performance modes. Check focus borders, pointer, fallback images
and scroll restoration before changing app styles.

Keep the production grid. Blits WebGL is the strongest candidate for a
follow-up trial at 2x. PixiJS did not show a clear advantage over Blits.
Measure a real panel with incremental artwork, physical input, pointer,
Back, badges, long titles, paging, lifecycle and retained graphics memory.
Do not infer reduced remote latency or a migration benefit from these
isolated warm runs.

## Phase 46: landscape card clipping

On the Phase 43 TV build, repeat the 24-step Movies route with no overlay.
Apply the candidate radius rule temporarily to the live card nodes. Change
only runtime theme and animation attributes and restore them after each
pass. These are CSS comparisons, not complete mode changes: the grid
overhang and JS configuration remain those of the original session.

| Theme and styling | Frame p95 before / after (ms) | Gaps over 100 ms before / after | Response p95 before / after (ms) |
| --- | ---: | ---: | ---: |
| Elegant Performance | 103 / 79 | 17 / 4 | 60 / 49 |
| Classic Performance | 105 / 73 | 16 / 3 | 64 / 62 |
| Elegant Performance+ | 27 / 26 | 0 / 0 | 34 / 33 |
| Classic Performance+ | 33 / 25 | 0 / 0 | 34 / 35 |

The original Elegant Normal control measured 108 ms frame p95. Removing
only the outer radius measured 121 ms. Disabling only the image transition
measured 107 ms. The candidate kept overflow clipping and removed the
inner radius only on resting cards. Focused artwork retained its 24 px
radius. Keep Normal mode unchanged. The results are single passes on one
TV. Confirm on the packaged app with physical input before promotion.

## Phase 47: standalone Lightning Lab

The [standalone shell](../scripts/benchmarks/lightning/lab.mjs) uses Blits
2.18.0 and Lightning Renderer 3.14.0. The package ID is separate from the
main app. The Phase 47 build had no Jellyfin login or playback. It started with generated
cards. The [navigation model](../scripts/benchmarks/lightning/model.mjs)
reveals local items in batches of 18, recycles 12 slots and animates the
scroll offset with a 230 ms cubic curve. Back dismisses local details.
The app has no background rendering loop of its own when idle.

### Build and test

From the repository root, use a temporary dependency directory. Do not
add these packages to the app manifest. The following build targets the
tested Chromium 120 TV only.

```sh
lab=$(mktemp -d)
npm install --prefix "$lab" --ignore-scripts --no-audit --no-fund @lightningjs/blits@2.18.0 @lightningjs/renderer@3.14.0 esbuild@0.28.2
mkdir "$lab/app"
cp scripts/benchmarks/lightning/index.html scripts/benchmarks/lightning/appinfo.json icon.png "$lab/app/"
blits="$lab/node_modules/@lightningjs/blits"
renderer="$lab/node_modules/@lightningjs/renderer"
cp LICENSE "$lab/app/LICENSE.txt"
cp "$blits/LICENSE" "$lab/app/APACHE-2.0.txt"
cat "$blits/NOTICE" "$renderer/NOTICE" > "$lab/app/NOTICE.txt"
NODE_PATH="$lab/node_modules" "$lab/node_modules/.bin/esbuild" scripts/benchmarks/lightning/lab.mjs --bundle --target=chrome120 --minify --format=iife --outfile="$lab/app/lab.js"
ares-package --no-minify "$lab/app" --outdir "$lab"
node --test scripts/benchmarks/*.test.mjs scripts/benchmarks/*/*.test.mjs
```

For the [standalone glass Home lab](lightning-home.md), replace
`scripts/benchmarks/lightning/lab.mjs` with `scripts/benchmarks/lightning/glass.mjs`
in the bundle command. Keep both Lightning packages and notices. Expect
`lightning-glass` in the inspector. Use a fresh output directory for each build.

For the [Home, Movies and Details shell](lightning-shell.md), use
`scripts/benchmarks/lightning/shell.mjs` instead. Set `--target=chrome87`.
Expect `lightning-shell` in the inspector. Keep the same package ID and notices.
The comparison driver is a separate test tool. Do not include the driver in the IPK.

For each standalone DOM or hybrid control, use a clean temporary directory.
Install only `esbuild@0.28.2` in that directory. Use the same commands,
but omit the Blits and Renderer paths, Apache license and NOTICE copies.
Keep the application license. Select one entry in `scripts/benchmarks/lightning/`:

| Entry | Inspector renderer | View |
| --- | --- | --- |
| `lab.mjs` | `lightning` | Blits with Lightning Renderer |
| `dom.mjs` | `dom` | Original standalone DOM control |
| `dom-layered.mjs` | `dom` | DOM with a transform hint on each reusable card |
| `webgl2.mjs` | `webgl2` | Same hinted cards with a WebGL2 poster layer |

All variants use the same lab ID. Sign out before replacing a variant.
Check the installed bundle hash and `window.lightningLab.state().renderer`.
The hash distinguishes the two DOM builds. Check the CSS canvas bounds
and drawing buffer before a [matched comparison](renderer-comparison.md).

Install only the lab IPK on an authorized TV. For a live run, follow the
[TestUser procedure](lightning-lab.md). For an offline comparison, use the Phase 44 capture
procedure with TestUser. Pass the snapshot data array, not IDs, account
details or server URLs, to `window.lightningLab.load(data)` in the lab
inspector. Use an in-memory bridge and never save the capture. Verify
`window.lightningLab.state()` reports the snapshot source, index 0 and
18 items initially available. Repeat 12 Down and 12 Up pairs at 480 ms.
Record callback gaps, time to the second callback, and time until the
rounded scroll position matches its target. Check mouse movement, click,
wheel, Enter and Back. Call `window.lightningLab.reset()` after the test.
Release the original capture and return to Home.

### Standalone results

Both 3840 x 2160 WebGL runs used the 42 captured Movies cards. The first
revealed 18, 36 and 42 items. The second started with all 42 available.

| Pass | Steps | Frame median / p95 / max (ms) | Second callback p95 (ms) | Rounded target p95 (ms) |
| --- | ---: | ---: | ---: | ---: |
| First | 24 | 17 / 18 / 46 | 44 | 223 |
| Repeat | 24 | 17 / 18 / 25 | 41 | 221 |

No gap exceeded 100 ms. Separate injected mouse and key events opened
details at indices 1 and 5. Back retained each selection. A wheel step
advanced from 0 to 3. A separate GPU readback detected varied artwork
pixels and visible text. The check did not establish exact image identity
or physical input behavior.

The snapshot excludes Jellyfin requests, live pagination and cold network
decode. The Phase 47 prototype also omitted Enact, the production toolbar,
theme effects and playback. Do not compare these results directly with a live route.
