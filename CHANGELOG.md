# Changelog

Changes to the `bobinejs` npm package and the shadcn registry items. The
registry always serves `main`. The package ships the same source at each
version below.

## 0.3.0

The core, the framework adapter and the styles are now separate. A host
loads only the entry it imports.

### Added

- `bobinejs/element`: the `<bobine-video>` and `<bobine-audio>` custom
  elements, for pages with no framework and no bundler. The page keeps
  `controls` on its media element, so the media plays without JavaScript.
- `labels` on both players and on the elements. Every control label, tooltip
  and screen reader announcement takes a translation, including the seek
  slider's `aria-valuetext`.
- `group` on both players and on the elements. Players in one group pause
  each other, so only one plays at a time. It works across React and the
  elements on one page.
- `nativeFallback` on both players. It keeps the browser's controls in the
  server HTML until the player mounts.
- `bobinejs/bobine.css`: precompiled CSS with no reset. Its classes start
  with `bobine-` and its tokens live on `[data-bobine]`. Theme it with
  `--bobine-*` custom properties.
- `bobinejs/themes/shadcn.css` maps the tokens onto shadcn tokens.
  `bobinejs/tailwind.css` adds the `bobine-*` colour utilities.
- `useMediaLabels()`, `MediaLabels`, `resolveLabels()` and
  `labelsFromData()`.

### Changed

- React 18 is supported. `react` and `react-dom` are optional peers, needed
  only by `bobinejs/react`. Tailwind CSS is no longer a peer.
- Every React part forwards its ref with `forwardRef`.
- The registry items copy `bobine.css`, the theme file and the Tailwind
  utilities, and no longer depend on the shadcn `utils` item.

### Migration from 0.2

| Change | Before | After |
| --- | --- | --- |
| React import | `from "bobinejs"` | `from "bobinejs/react"` |
| Core import | `from "bobinejs/core"` | `from "bobinejs"` |
| CSS | `@import "bobinejs/styles.css"` after Tailwind | `@layer theme, base, bobine, components, utilities;` first, then `@import "bobinejs/bobine.css" layer(bobine);`, `@import "bobinejs/themes/shadcn.css" layer(bobine);` and `@import "bobinejs/tailwind.css";` |
| Video tokens | `--media-foreground`, `--media-scrim` | `--bobine-scrim-foreground`, `--bobine-scrim` |
| Colour utilities | `bg-media-scrim`, `text-media-foreground` | `bg-bobine-scrim`, `text-bobine-scrim-foreground` |
| `describeMediaError` | English only | Takes an optional `labels` argument |
| Registry copies | Tailwind class strings | `bobine-*` classes and a copied `bobine.css` |

Props, `data-*` attributes, `data-slot` names, the `group/media` class and
the keyboard keys do not change. A registry install from 0.2 can run the
shadcn add command again, then add the style imports to the global CSS file.

## 0.2.3

### Fixed

- `MediaVideo` hides WebKit's built-in video controls. Some iOS in-app
  browsers, such as X's, disallow inline playback, and WebKit then forces its
  own controls on even without the `controls` attribute, drawing them over the
  player's control bar.

## 0.2.2

### Fixed

- `hlsLoader` plays HLS natively on Safari and every iOS browser, which all
  run WebKit, instead of downloading hls.js there. Other browsers still use
  hls.js, because Chrome 142 and later report native HLS support but cannot
  parse common MPEG-TS streams.

## 0.2.1

### Fixed

- The AudioPlayer's artwork outline uses the `foreground` token instead of a
  `dark:` class, so it follows a `.light` or `.dark` wrapper around the
  player. Wrapping one player in either class themes it with your app's own
  palette, for a light player on a dark page or the reverse. The
  [Theming guide](https://bobine.fyi/docs/guides#theming) shows how.

## 0.2.0

### Added

- `MediaState.hasSource`: false while the element has no source. The play
  button is disabled until there is one.
- `formatTime(seconds, reference)`: pass the duration as `reference`, so every
  time in one player has the same fields (`0:00:05` beside `10:00:01`).

### Fixed

- HLS plays in current Chrome. Chrome 142 and later report native HLS support,
  but cannot parse common MPEG-TS streams, so `hlsLoader` now uses hls.js
  wherever Media Source Extensions exist.
- A caption track marked `default` is on at load.
- Captions decode HTML entities, so `Q&amp;A` reads `Q&A`.
- Long caption track labels wrap in the settings menu. When the menu scrolls,
  its list fades at the bottom edge.
- Caption text and the time label size to the player, so small players keep
  their captions and their seek bar.
- RTL pages: the control bars, times and rate stay left to right. Cues,
  titles and descriptions follow their own direction.
- A cover image that fails to load falls back to the round play button.
- A clip under a second shows `0:01`, not `0:00`.
- The error message reads "This media couldn't be loaded.", because a 404
  reports as an unsupported format in every browser.
- `media.tsx` passes the React hooks lint rules of `eslint-config-next` 16.
- The package's `cn` no longer carries the docs site's type scale.
- `package.json` sets a top-level `types` field.

## 0.1.0

First release.
