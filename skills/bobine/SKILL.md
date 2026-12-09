---
name: bobine
description: Add or change bobine video and audio players in a React project or a plain HTML page. Use when replacing <video> or <audio> elements, installing bobine with the shadcn CLI or npm, using the <bobine-video> and <bobine-audio> custom elements, composing a custom player from bobine's Media* parts, translating the controls, playing HLS or other adaptive streams, or debugging a bobine player.
---

# bobine

bobine is a set of drop-in video and audio players. In React, the shadcn CLI copies the source into the project, so the user owns and can edit every file, or the project installs `bobinejs/react`. A page without React uses the `<bobine-video>` and `<bobine-audio>` custom elements from `bobinejs/element`. The players keep every native prop of `<video>` and `<audio>`.

The full docs are plain text at `https://bobine.fyi/llms-full.txt`. Read that file before a large change.

## When to use it

- The project uses React 18 or 19, or it is a page with no framework.
- The user wants a styled player that matches their theme in light and dark.

Do not use bobine for DRM-protected streams, or for a video editor or timeline.

## Install

If the project has no `components.json`, run `npx shadcn@latest init` first. The add command stops on a prompt without it.

```bash
npx shadcn@latest add https://bobine.fyi/r/video-player.json   # VideoPlayer
npx shadcn@latest add https://bobine.fyi/r/audio-player.json   # AudioPlayer
npx shadcn@latest add https://bobine.fyi/r/media.json          # unstyled Media* parts
npx shadcn@latest add https://bobine.fyi/r/media-hls.json      # hlsLoader for .m3u8
```

Each item copies `styles/bobine.css`, `styles/themes/shadcn.css` and `styles/tailwind.css`. Add them to the global CSS file, with the layer order first:

```css
@layer theme, base, bobine, components, utilities;

@import "tailwindcss";
@import "../styles/bobine.css" layer(bobine);
@import "../styles/themes/shadcn.css" layer(bobine);
@import "../styles/tailwind.css";
```

Without the layer order, Tailwind's reset lands over the player and utilities in `className` lose to it.

## Plain HTML

Wrap the media element and keep `controls` on it. The page then plays without JavaScript. The player removes the native controls when it takes over.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bobinejs@0.3/dist/bobine.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/bobinejs@0.3/dist/element.js"></script>

<bobine-video group="films">
  <video src="/clip.mp4" poster="/clip.jpg" controls playsinline></video>
</bobine-video>
```

Attributes: `group`, `labels` (JSON), `persist-key`, `idle-timeout`, `hotkeys="false"`, `tooltips="false"`. `<bobine-audio>` also takes `heading`, `description`, `artwork` and `show-speed`.

## Replace a native element

1. Import `VideoPlayer` from `@/components/ui/video-player`, or `AudioPlayer` from `@/components/ui/audio-player`.
2. Change the element name. Keep `src`, `poster`, `loop`, `muted`, `preload` and the other native props.
3. Remove the `controls` attribute. The player draws its own controls.
4. Move `<track>` children into the `tracks` prop: `[{ src, label, srcLang, kind?, default? }]`.

```tsx
<VideoPlayer src="/clip.mp4" poster="/clip.jpg" tracks={[{ src: "/clip.en.vtt", label: "English", srcLang: "en" }]} />
```

## Props to know

- `className` styles the media element. `frameClassName` styles the outer frame. Put size, radius and layout classes on `frameClassName`.
- `metadata` sets the title, artist, album and artwork in OS media controls and lock screens.
- `persistKey` remembers volume, mute and speed in localStorage.
- `tooltips={false}` turns off the small labels with shortcuts over the controls. They are on by default.
- `labels` translates every control label and announcement. Keys left out stay in English. In HTML, a function label is a template string such as `"{current} / {duration}"`.
- `group` makes players with the same name pause each other.
- `nativeFallback` keeps the browser's controls in the server HTML until the player mounts.
- `AudioPlayer` also takes `title`, `description`, `artwork` and `showSpeed`.
- Colours come from `--bobine-*` tokens (`--bobine-accent`, `--bobine-scrim`, `--bobine-radius` and more). Set them on the player or an ancestor. With the shadcn theme file, the players follow the app's shadcn theme. To pin one player to dark, wrap it in `<div className="dark">`. For light inside a dark page, wrap it in `.light` and change `:root {` to `:root, .light {` in `globals.css`, because shadcn defines the light tokens on `:root` only. Do not hardcode colours on the player for this.

## Streams and loaders

- For `.m3u8`, pass `loader={hlsLoader}` from `@/lib/media-hls`. Use it in a client component (`"use client"`). hls.js loads only when an HLS source appears. Safari and every iOS browser play HLS natively and never load hls.js.
- A custom loader has the type `MediaSourceLoader`: `(media, src) => cleanup | void`. When a loader is set, bobine does not put `src` on the element. The loader must set `media.src` for any source it does not handle. Return a cleanup function.

## Compose a custom player

Use the parts from `@/components/ui/media` inside `<MediaRoot>`: `MediaVideo` or `MediaAudio`, `MediaSurface`, `MediaControls`, `MediaSeek`, `MediaVolume`, `MediaTime`, the `Media*Button` family, `MediaSettings`, `MediaCaptions`, `MediaLoading` and `MediaErrorMessage`. Read state with `useMedia(selector)` and act with `useMediaStore()`. Each part exports its props type as its name plus `Props` (`MediaSeekProps`, `AudioPlayerProps`), for wrappers that extend one.

`MediaRoot` exposes `data-paused`, `data-playing`, `data-started`, `data-waiting`, `data-idle` and `data-fullscreen`. Style against them with the `group/media` variants instead of copying state into React.

## Common mistakes

- Size classes on `className` instead of `frameClassName`. The frame then does not resize.
- `hlsLoader` imported into a server component. Move the player into a client component.
- A custom loader that returns early for non-matching sources without setting `media.src`. Those sources then never play.
- Restyling the installed components without being asked. They already use the project's theme through the theme file.
- Importing `bobinejs/bobine.css` after `tailwindcss` without `layer(bobine)` and the `@layer` order line.
- Removing `controls` from the media element inside `<bobine-video>`. The page then has no controls without JavaScript.
- Keyboard shortcuts apply only to the focused player. This is by design, so several players can share a page.
