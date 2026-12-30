# Lightning panel checks

This standalone experiment tests navigation, glass and artwork. It does
not replace Breezyfin. Use the [shell build](lightning-shell.md#repeat-the-comparison)
with the lab package ID. Do not copy test dependencies or drivers into
either app. Keep the Enact app and its saved settings separate.

## Access and boundaries

- In the sample catalog, open Account. Enter the Jellyfin server address.
  Select Quick Connect and authorize the lab as TestUser. The lab rejects
  any other account. Use Account > Sign out before leaving the lab.
- The [session](../scripts/benchmarks/lightning/session.mjs) keeps the token
  in memory. Catalog requests use the production query builders through a
  [read-only adapter](../scripts/benchmarks/lightning/browse-api.mjs).
  Authentication and logout are separate from catalog requests.
- The lab owns navigation, focus and glass. It does not import Spotlight
  or React hooks. The [route stack](../scripts/benchmarks/lightning/route-stack.mjs)
  retains Home and up to six recent visits. Back must close a sheet before
  it leaves its parent. Leaving a route cancels unfinished work. Only the
  main Movies pager can outlive the stack.
- The [shared grid](../scripts/benchmarks/lightning/grid-browser.mjs)
  recycles 12 tiles. All live grids use the artwork pool and bounded
  label protection. A pager must advance by the server cursor, not the
  displayed item count. When a page adds no new items but more pages
  exist, press Down at the end or select **Load next page**. The pager
  must not request more empty pages without input.

## Screen coverage

| Screen | What to check | Limit |
| --- | --- | --- |
| Home and More | Select a row heading. Open the full collection and return to the same origin. | English profile, up to five Home rows. |
| Libraries | Open Movies or another video library. Change the type or watched filter. | Only applicable filters appear. |
| Favorites and Watchlist | Open each grid separately. Check a movie and a series. | Reads `IsFavorite` and `Likes` respectively. |
| Search | Use the on-screen keyboard or hardware input. Edit a query. Select a recent term. | Up to five recent terms for the lab session. |
| Calendar, Discover and My Requests | Change the week or feed. Check unavailable and empty states. | Calendar and Discover need the optional plugin. My Requests can use TestUser tags. An external listing is not a playable item. |
| Details | Check Audio, Subtitle, Play, cast, related titles, a series, seasons and episodes. | Favorite, Watchlist and Watched changes only affect the current preview. |
| Player | Open the preview. Check the timeline, seek step, track sheets, episode list and Back. | Opening the preview must not start a video. |
| Settings | Open Account > Settings. Check Info, Home, Playback, Display, About and Diagnostics. | Changes apply to the session only. Grid options apply on the next entry. |
| SyncPlay and Watch Party | Open Sync. Check group listing, host and participant previews, title selection and Back. | Only **Find groups** reads live groups. No room creation, joins, invites or synchronized playback. |

The [test player](../scripts/benchmarks/lightning/player-browser.mjs)
requires a separate **Play muted** action. It can open a local original
movie or episode. The lab can request a native audio track and load
SRT or WebVTT through the server text endpoint. Unsupported subtitle
formats remain unavailable. The lab does not report progress, select a
transcode, or test HDR, Dolby Vision, audio sync or subtitle parity.
The browser test uses a silent generated color clip. The automated TV
route stops at the Player preview.

## Browser checks

Use the paths from the [build procedure](lightning-shell.md#repeat-the-comparison).
Keep the separate inspector bundle outside `$lab/app`.

```sh
dir=scripts/benchmarks/lightning
"$lab/node_modules/.bin/esbuild" "$dir/panel-journey.mjs" --bundle --target=chrome87 --format=iife --global-name=PanelCheck --outfile="$lab/journey.js"
node "$dir/shell-smoke.mjs" "$PLAYWRIGHT_CORE" "$CHROME" "$lab/app/index.html" --panels --player --sections --journey="$lab/journey.js"
node "$dir/shell-smoke.mjs" "$PLAYWRIGHT_CORE" "$CHROME" "$lab/app/index.html" --panels --player --sections --journey="$lab/journey.js" --legacy
```

To run all routes in one session, build the comparison and
[retention](lightning-shell.md#replay-label-retention) drivers first.
Add `--compare="$lab/compare.js" --retention="$lab/retention.js"` to
the panel command. The retention and panel drivers each restart the
test fixture before the comparison. The final Movies visit must reuse
the four pages from the comparison.

The test server accepts synthetic data only. Check track label widths,
subtitle Off, late captions, keyboard focus, inactive plugin listings,
request tag filtering, nested Back and sign-out. The test must reject
unexpected origins and writes. The legacy run masks newer browser APIs.
It does not replace a test on older TVs.

## TV checks

Start with the first card on TestUser Home at 1920 x 1080. Wait for
artwork to settle. In the authorized lab inspector, load the separate
`journey.js` bundle and run one scenario at a time:

```js
await PanelCheck.panelJourney({scenario: 'browse'});
await PanelCheck.panelJourney({scenario: 'controls'});
```

The [driver](../scripts/benchmarks/lightning/panel-journey.mjs) sends
synthetic key and pointer events. It must stop on trusted key, pointer
button or wheel input, focus loss or unexpected video. Compare the same
route and pace. Record the first run separately. `first` is the first
callback that observed the target state. Callback rates are not frame
presentation rates. Do not export session data or catalog details.

For the physical check, use both the Magic Remote and the directional
keys. Inspect the rim and contrast over white and striped artwork. Check
the software keyboard, long track labels, sheet paging, pointer takeover,
Back and return focus. Check that the selected card keeps its artwork
after a rapid reversal. Sign out and confirm that no video, retained
labels or live artwork remain. Return to the original launcher and
restore the requested screen state.

## Expanded shell measurements

One webOS 25 TV ran the installed shell at 1920 x 1080 with TestUser.
The same build ran both settings in each comparison. The rates below
count animation callbacks, not frames displayed by the TV. Compare
settings within the same route. Do not compare absolute rates between
this build and the [isolated label test](lightning-shell.md#retention-measurements).

### Movies

Each pass used adaptive glass, one-row preload and 84 artwork entries.
The [driver](lightning-shell.md#replay-label-retention) sent Down and Up
at 120 ms intervals. A means retention off.
B means retention on. The 36-row blocks used AB, BA and ABBA. The
96-row blocks used AB and BA. Each warm pass requested 90 images on
the short route or 450 on the long route.

| Rows per direction | Retention | Moves | Callbacks/s min / mean / max | Gap p95 / max (ms) | Gaps over 50 ms | Poster ready with first focus |
| --- | --- | ---: | --- | --- | ---: | ---: |
| 36 | Off | 288 | 26 / 38.95 / 59 | 43.1 / 58.9 | 15 | 276 |
| 36 | On | 288 | 28 / 41.21 / 60 | 40.5 / 92.9 | 11 | 277 |
| 96 | Off | 384 | 25 / 32.74 / 58 | 47.4 / 84.3 | 47 | 363 |
| 96 | On | 384 | 24 / 32.73 / 60 | 46.8 / 64.0 | 31 | 357 |

All 1,344 moves met the poster check at the end of the input interval.
The first 96-row visit requested 493 images with retention on. It had no
late posters. The short runs after a panel tour and a pointer check
started with 133 and 92 requests respectively. Including both extra
blocks gives a mean of 40.11 off and 41.03 on across 1,152
moves. The largest short gap was worse with retention. The long run
showed fewer long gaps but no mean speed gain. On that run, six fewer
posters were ready at first focus with retention on.

The label peaks were 177 textures and 4,194,255 bytes. A long pass
released up to 369 protections. No fallback occurred. Returning to Home
released all protections. Keep the limits. Do not increase the texture
budget to improve an average.

### Artwork turnover

The matched 96-row passes reused the same catalog pages. For each
callback gap, identify the most recent key at the start of the gap.
Group the keys by the number of new image requests in each input
interval. Compare only moves that shifted the recycled grid window.

| New image requests | Moves | Callback intervals | Mean callbacks/s | Gap p95 (ms) | Gaps over 50 ms |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 0 | 148 | 865 | 47.85 | 36.0 | 0 |
| 3 | 596 | 2,080 | 28.73 | 48.6 | 78 |

The other 24 moves did not shift the window or made one or two requests.
The same 78 long gaps fell in the three-request group when measured at
the midpoint or end of the gap. The difference occurred in both
directions and with both retention settings. On the 36-row route,
24 of 26 long gaps started in the three-request group.

Image requests and evictions usually occurred together. Of the 596
three-request moves, 583 also evicted three images. The comparison
does not identify the cost of the network, decoding, eviction or GPU
upload separately. The [artwork turnover tests](lightning-shell.md#artwork-turnover)
compare source keys, poster cropping and scheduled bindings under the
same limits. A retained blob can still need another decode. CPU time
inside an upload call does not measure GPU completion time.

### Cross-panel navigation

Each route ran four times at 140 ms per input, in adaptive, static,
static and adaptive order. The controls route includes Search, Settings
and group previews. The browse route includes live network requests.

| Route | Glass | Actions | Callbacks/s min / mean / max | Gap p95 (ms) | State response p50 / p95 (ms) |
| --- | --- | ---: | --- | ---: | --- |
| Browse | Adaptive | 66 | 37 / 51.16 / 60 | 38.9 | 20 / 239 |
| Browse | Static | 66 | 40 / 51.45 / 60 | 35.8 | 22 / 198 |
| Controls | Adaptive | 82 | 57 / 59.67 / 61 | 23.9 | 17 / 26 |
| Controls | Static | 82 | 55 / 59.64 / 61 | 18.4 | 17 / 24 |

The first timed Discover request took 931 ms. The route changed after
973 ms. The next three requests took 15 to 20 ms. The route changed
after 64 to 80 ms. These timings do not isolate shader cost. Keep
adaptive glass for visual checks. One additional 33-action run after
deep scrolling also returned to Home. The final nine runs had no
artwork or texture errors. The test did not start video.

The following checks caught differences from the synthetic server:

- Calendar rejected timestamps with HTTP 400. The plugin accepted UTC
  dates with an inclusive seven-day range. An empty week returned 200.
- A Search window with 12 episodes made 24 failed image requests.
  The grid now tries series artwork before the untagged episode image.
  The episode remains the selection target. The repeat check loaded all
  12 posters and the backdrop. Three rows of navigation passed.
- In a separate pointer test, 100 synthetic moves across five targets
  caused four grid updates. Clicking the focused poster opened Details.
  Back restored the original card. Physical remote checks remain open.
