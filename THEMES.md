# Breezyfin Themes Guide

Media card status pills use theme surfaces without per-card backdrop filters.

This guide explains Breezyfin theme ownership and the safe extension process.

## 1) Overview

Breezyfin uses a layered theme model:

1. Global tokens and behavior in `src/global.css`.
2. Theme token packs in:
   - `src/styles/themes/classic.css`
   - `src/styles/themes/elegant.css`
3. Panel/component local styles in module LESS files and split subfiles.
4. Runtime capability + mode attributes set by the app root.

All theme files are loaded from `src/index.js`.

Lightweight subtitles separate authored ASS layout from managed captions. Theme caption
insets, padding, line spacing, and theme-based controls shifts apply only to managed layout.
Authored ASS margins use the visible video stage and source typography. The existing
styled-layer offset setting remains the owner of optional offsets for authored cues.
The Lightweight drawing canvas fills the visible video stage inside the styled layer.
Dense repeated non-karaoke run styles may use line-scoped CSS rules. Keep the
theme variables and distinct content and outline layers in both styling paths.
Run selectors must apply the outline and shadow expressions only where needed.
Keep the overlay defaults for plain captions. Do not clip authored effects.
Themes and performance modes must not animate, filter, or reposition it independently.
While controls are visible, Lightweight may shift unpositioned top or bottom dialogue
clear of the corresponding measured control bar without changing its authored margins.
This temporary offset does not
move positioned signs, drawings, or lyric effects and is not a theme animation.
Matching foreground and animated-color ASS text layers remain fixed together. Inline
fill, outline, and shadow layers must share the dialogue cue's geometry transform.
Managed fitting uses a geometry transform, not a decorative animation. Performance modes
must not disable that transform.

## 2) Runtime attributes

The app sets the theme/mode/platform attributes in `src/App/App.js`.

CSS selectors use these attributes:

- `data-bf-nav-theme`: `classic` or `elegant`
- `data-bf-animations`: `on` or `off` (Performance Mode)
- `data-bf-all-animations`: `on` or `off` (Performance+ Mode)
- `data-bf-input-mode`: `pointer` or `5way`
- `data-bf-platform-webos`: `on` or `off`
- `data-bf-webos-version`: detected major webOS version
- `data-bf-webos-v6-compat`: `on` or `off`
- `data-bf-webos-v22-compat`: `on` or `off`
- `data-bf-webos-legacy`: `on` or `off`
- `data-bf-flex-gap`: `on` or `off`
- `data-bf-aspect-ratio`: `on` or `off`
- `data-bf-backdrop-filter`: `on` or `off`

Version/capability detection is implemented in `src/utils/platformCapabilities.js`.

## 3) Core theme files

### Token files

- `src/styles/themes/classic.css`
  - Defines Classic tokens and classic baseline surfaces.
- `src/styles/themes/elegant.css`
  - Defines Elegant tokens and elegant-specific typography/chrome overrides.

### Global behavior

- `src/global.css`
  - Shared layout tokens (`--bf-header-height`, `--bf-toolbar-height`, panel offsets).
  - Sandstone chrome normalization.
  - Performance mode and Performance+ global behavior.
  - Root overscroll behavior, scrollbar hiding rules, shared input/button behavior.

### Shared style primitives

- `src/styles/cardStyles.less`
  - Reusable card shells, focus effects, image shells, and shared status badge primitives (default/count, watched, favorite).
  - Landscape grid images use the theme focus border without a shadow or border transition. The artwork fade remains independent.
  - All four landscape artwork corners must stay rounded before, during and
    after focus or hover. The optimized Library clips the artwork and its
    overlays inside the image border, not the outer shell that includes the
    title. Use border-box sizing so the border fits the available width.
  - The static Library surface removes the extra gradient under the bitmap
    and its opacity transition. The pending image must remain transparent.
    Keep the loading hint, placeholder, status overlays and focus border.
  - `data-bf-library-image-layers="on"` requests `will-change: transform`
    only on mounted landscape images in active Library results. Do not apply
    the hint to card shells, labels, badges or backdrops. The root suspension
    attribute disables the hint. The rule must not transform the image.
- `src/styles/popupStyles.module.less`
  - Shared popup surface skin with Classic/Elegant token usage.
- `src/styles/popupStyles.js`
  - JS export for popup style class wiring.
- `src/styles/popup-styles/_popup-styles-compat-webos6.less`
  - webOS 6 popup fallback behaviors (solid-surface compatibility path).
- `src/styles/panelLayoutMixins.less`
  - Shared panel fill container mixin.
- `src/styles/surfaceMixins.less`
  - Shared popup/button surface behavior and the tokenized panel scrollbar used by
    bounded native overflow regions.
- `src/styles/compatMixins.less`
  - Shared compatibility mixins (gap fallbacks, scroll metric stabilization).

## 4) Panel styles split pattern

Most panels use split files under `*-panel-styles/`:

- `_...-base.less`: default/base structure
- `_...-elegant.less`: Elegant-only overrides
- `_...-shared-tail.less`: shared cleanup/performance tail rules
- `_...-compat-webos6.less` or `_...-compat-webos22.less` (when needed)

Examples:

- `src/views/MediaDetailsPanel.module.less`
- `src/views/SearchPanel.module.less`
- `src/views/LibraryPanel.module.less`
- `src/views/FavoritesPanel.module.less`
- `src/views/LoginPanel.module.less`

### Component-level split/compat examples

- `src/components/Toolbar.module.less`
- `src/components/toolbar-styles/_toolbar-compat-webos6.less`
- `src/components/HeroBanner.module.less`
- `src/components/hero-banner-styles/_hero-banner-compat-webos6.less`
- `src/components/BreezyLoadingOverlay.module.less`
- `src/components/PosterMediaCard.module.less`
- `src/components/MediaRow.module.less`
- `src/components/media-row-styles/_media-row-compat-webos6.less`

### Cinematic Home cards

The cinematic card paints `--bf-theme-card-surface-gradient` on its
non-interactive `::before` behind the image. Keep the gradient off the box
that changes border color on focus or hover. The [TV comparison](docs/browse-motion.md#phase-67-home-poster-backing)
measured longer frame gaps when the same box painted both.

The backing and image must share the same width, aspect ratio and corner
radius. The backing uses padding equal to the image border width so the
gradient extends under the translucent border. Keep explicit legacy sizes
for both in the MediaRow compatibility file. The image still clips the
artwork, bottom fade and status overlays in both themes and all modes.

## 5) Theme features by mode

### Classic

- Simpler chrome and stronger opaque surfaces.
- Uses Classic token set and shared global behavior.
- Native panel header is hidden via Classic theme selector.

### Elegant

- Uses the compact pill header across shared-toolbar panels, plus liquid/glass layers for popups and selected surfaces.
- Stronger tokenized gradients and blur/saturation behavior.
- Elegant toolbar can use SVG distortion when supported.

### Performance Mode (`data-bf-animations='off'`)

- Reduces expensive transforms/animations.
- Keeps readability and key visual structure.
- Selective blur reductions happen in global and panel-specific shared tails.
- The compact Elegant header keeps its backdrop blur but disables SVG distortion; Performance+ and webOS 6 use the static non-blurred fallback.
- During [Home scrolling](HELPERS.md#usehometoolbarmotion), the panel can
  set `data-bf-browse-motion="on"`. The compact Elegant tabs and action
  icons omit live glass filters until the scroll ends and the idle timer
  expires. Use theme surface tokens for contrast. Do not change global
  performance attributes or focus styles.
- `data-bf-library-surface="static"` on Library replaces live filters on the
  Classic toolbar, Elegant compact tabs and actions, and browse controls.
  Keep these surfaces stable at rest and during motion. Do not change popup
  glass or apply the Library attribute to the document.
- The shared three-stroke gust loading indicator remains animated; only Performance+ makes it static.

Semantic tokens define Hero backdrops, media-panel atmosphere, fallback-title contrast,
Elegant glass effects, card placeholders, and loading colors. The tokens live in
`src/styles/global-styles/_global-root.css` and the Classic and Elegant token packs.

Normal mode uses a low-resolution, server-blurred Jellyfin image with darkening.
Performance uses a smaller image with less server blur. Performance+ uses an unblurred
image at lower opacity. Authenticated plugin artwork requests an equivalent width,
quality, and blur variant from the plugin. Do not apply full-screen CSS blur.

Player track changes dim the selected trickplay frame over the player background.
Crop the sheet before softening the reduced-size frame. Performance Mode reduces
the blur and removes the fade. Performance+ keeps the dimming without blur.

### Performance+ Mode (`data-bf-all-animations='off'`)

- Shared popup surfaces use the opaque panel background token without backdrop blur.

- Disables transitions/animations globally.
- Media filters use Sandstone's `noAnimation` path. CSS cannot provide the
  transition-end event that the animated popup needs to restore focus.
- Forces lower-cost surfaces (often less blur and simpler backgrounds).
- Used as maximum stability/performance mode.

## 6) Compatibility patches

Compatibility is capability-driven and scoped by root attributes.
The active legacy-style rationale, removal conditions, and validation contract are tracked
as WA-007 in `WORKAROUNDS.md`.

### webOS 6 compatibility

- Gap fallbacks for engines without reliable `gap` support.
- Legacy navbar rendering path in toolbar compat file.
- Panel-specific spacing/layout fallbacks.
- Prefer concrete dimensions for unstable card/media layouts on legacy engines:
  - define explicit `width`/`height` in compat files when `aspect-ratio` and implicit flex sizing produce whitespace or stretched media.
  - keep these overrides scoped to webOS6/legacy selectors only.

Key files:

- `src/components/toolbar-styles/_toolbar-compat-webos6.less`
- `src/views/media-details-styles/_media-details-compat-webos6.less`
- `src/views/login-panel-styles/_login-panel-compat-webos6.less`
- `src/components/media-row-styles/_media-row-compat-webos6.less`
- `src/components/hero-banner-styles/_hero-banner-compat-webos6.less`
- `src/styles/popup-styles/_popup-styles-compat-webos6.less`

### webOS 22 compatibility

- Scroll metric stabilization for panel grids.

Key files:

- `src/views/search-panel-styles/_search-panel-compat-webos22.less`
- `src/views/favorites-panel-styles/_favorites-panel-compat-webos22.less`

## 7) Settings storage

Theme-related settings are managed from `src/views/SettingsPanel.js` and persisted via `src/utils/settingsStorage.js`.

Relevant settings:

- `navbarTheme` (`classic` or `elegant`)
- `disableAnimations` (Performance Mode)
- `disableAllAnimations` (Performance+ Mode)

Default theme is Elegant unless settings explicitly switch to Classic.

The Player track selector uses Sandstone's normal popup transition in Normal
mode. Performance and Performance+ use `noAnimation` on that popup. The
selector must keep the same theme surface and focus handling in all modes.

Subtitle appearance offsets use shared CSS variables in the Player overlay. Ordinary
text offsets apply only to the bottom region. Top and middle text retain their positions.
`Apply Offsets to Entire Styled Layer` is opt-in. The switch translates the complete
styled layer, including authored signs, drawings, and clips. Lightweight ASS and external
ASS/PGS renderers must use the same saved offsets. Styled bottom regions must not apply
the offsets a second time. Burned-in server subtitles cannot use client overlay offsets.
Custom text and outline colors accept normalized three-digit or six-digit hex input.
Source-authored ASS colors retain their per-cue overrides.

## 8) Adding new theme features

Use this sequence:

1. Add or extend a token in the applicable Classic and Elegant token files.
2. Consume the token with `var(--token, fallback)` in panel/component styles.
3. Put structural/default rules in `_base.less`.
4. Put Elegant-only styling in `_elegant.less` behind `:global([data-bf-nav-theme='elegant'])` when necessary.
5. Add capability-specific fallbacks only to compatibility files. Scope them with
   `data-bf-webos-*`, `data-bf-flex-gap`, or `data-bf-backdrop-filter`.
6. Put performance reductions in `_shared-tail.less`. Scope them with
   `data-bf-animations` or `data-bf-all-animations` so they apply last.
7. Do not hardcode a panel color when a suitable token exists. Add a reusable token when
   the color represents shared semantics.

## 9) Validation procedures

Before merging theme changes, test:

1. Classic + normal mode
2. Elegant + normal mode
3. Elegant + Performance Mode
4. Elegant + Performance+ Mode
5. webOS 6 compat path (gap/layout/nav fallback)
6. webOS 22-24 compat path (grid scroll metrics)

Also verify:

- Focus/hover states are operational in both pointer and 5-way input.
- Classic and Elegant toolbar glyphs inherit the action foreground. Pointer hover
  and remote focus use the button accent. A stationary pointer must not keep
  an unfocused icon highlighted in 5-way mode. Avatar images retain their colors.
- Generic button text and icons use the theme accent on hover/focus/active states. Primary,
  warning, danger, and favorite actions keep their semantic foreground overrides.
  The shared behavior is controlled through `--bf-theme-button-fg`,
  `--bf-theme-button-fg-hover`, and `--bf-theme-button-fg-active`; use explicit semantic
  overrides for actions that must not inherit the generic accent.
- Popup surfaces and toasts still use tokenized colors.
- No panel uses fixed offsets that bypass shared layout tokens.
- `npm run audit:style-imports` passes so split style imports do not drift.
- `npm run audit:style-entries` passes so JS/JSX CSS/LESS entrypoint imports do not drift.
- `npm run audit:style-reachability` passes so split style files stay reachable from production JS style entrypoints.
- `npm run audit:stylelint` passes so CSS/LESS correctness rules do not regress.
- `npm run audit:style-vars` passes so custom property references resolve, include explicit fallbacks, or are narrowly allowlisted runtime-injected variables.
- `npm run audit:style-tokens` does not report raw-color usage above the checked-in baseline in `scripts/style-audit/raw-color-baseline.json`; reduce that baseline when existing literals are tokenized.

## 10) Related docs

- [`README.md`](./README.md)
- [`HELPERS.md`](./HELPERS.md)
- [`DEVELOPING.md`](./DEVELOPING.md)
- [`COMPONENTS.md`](./COMPONENTS.md)
- [`VIEWS.md`](./VIEWS.md)
- [`CHECKS.md`](./CHECKS.md)

### Technical Settings help controls

Technical Settings rows compose the existing setting control with a sibling
`PanelActionButton`. Help uses the existing shared button tokens and Settings popup
surface. The row uses flex layout and margins without new theme colors, blur effects,
or animations. Compatibility-specific adjustments must remain in compat files.
The question-mark action disables Sandstone's text-button minimum width and uses a
fixed 2.25rem circle with static focus geometry. Other panel action buttons keep their
existing dimensions.
