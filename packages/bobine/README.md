# bobine

Video and audio players that keep every native prop. Use them from React, or
from plain HTML with no framework and no bundler.

Two ways to use it:

- **Own the source** (React): `npx shadcn@latest add https://bobine.fyi/r/video-player.json`
- **Install the package**: `npm install bobinejs`

## Entry points

A page loads only the entry it imports.

| Import | Contents | Needs |
| --- | --- | --- |
| `bobinejs` | The core: store, behaviors, labels and groups. No framework. | Nothing |
| `bobinejs/element` | The `<bobine-video>` and `<bobine-audio>` custom elements | Nothing |
| `bobinejs/react` | `VideoPlayer`, `AudioPlayer` and the `Media*` parts | React 18 or 19 |
| `bobinejs/hls` | `hlsLoader`, which loads hls.js on demand | `hls.js` |
| `bobinejs/bobine.css` | The player stylesheet. Plain CSS with no reset | Nothing |
| `bobinejs/themes/shadcn.css` | Maps the player tokens onto shadcn tokens | shadcn tokens |
| `bobinejs/tailwind.css` | `bg-bobine-*` and `text-bobine-*` utilities | Tailwind CSS 4 |

React and hls.js are optional peer dependencies. npm installs neither for a
page that uses only the core or the elements.

## Plain HTML

Keep `controls` on the media element. The page then plays before the script
loads and without JavaScript. The player removes the native controls when it
takes over.

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bobinejs@0.3/dist/bobine.css" />
<script type="module" src="https://cdn.jsdelivr.net/npm/bobinejs@0.3/dist/element.js"></script>

<bobine-video group="films">
  <video src="/clip.mp4" poster="/clip.jpg" controls playsinline></video>
</bobine-video>

<bobine-audio heading="Episode 12" description="Field notes" show-speed>
  <audio src="/episode.mp3" controls></audio>
</bobine-audio>
```

With a bundler, `import "bobinejs/element"` once and link or import
`bobinejs/bobine.css`.

| Attribute | Element | Effect |
| --- | --- | --- |
| `group` | both | Players with the same group pause each other |
| `labels` | both | JSON labels. See [Labels](#labels) |
| `persist-key` | both | Remember volume, mute and speed in localStorage |
| `idle-timeout` | both | Milliseconds before the controls hide during playback |
| `hotkeys="false"` | both | Turn the keyboard shortcuts off |
| `tooltips="false"` | both | Turn the control tooltips off |
| `heading`, `description`, `artwork` | audio | The text and cover beside the controls |
| `show-speed` | audio | Show a playback speed toggle |

The element exposes `store` for custom controls and a `labels` property that
takes functions.

## React

```tsx
import { VideoPlayer, AudioPlayer } from "bobinejs/react"

<VideoPlayer
  src="/clip.mp4"
  poster="/clip.jpg"
  tracks={[{ src: "/clip.en.vtt", label: "English", srcLang: "en", default: true }]}
  persistKey="bobine"
  group="films"
/>

<AudioPlayer src="/episode.mp3" title="Episode 12" description="Field notes" artwork="/cover.jpg" showSpeed />
```

Import the stylesheet once. In a project without Tailwind:

```ts
import "bobinejs/bobine.css"
```

In a Tailwind CSS 4 project, declare the layer order first. Tailwind's reset
then stays under the player, and utilities in `className` win over it:

```css
@layer theme, base, bobine, components, utilities;

@import "tailwindcss";
@import "bobinejs/bobine.css" layer(bobine);
@import "bobinejs/themes/shadcn.css" layer(bobine);
@import "bobinejs/tailwind.css";
```

`nativeFallback` keeps the browser's controls in the server HTML until the
player mounts, for pages that must work without JavaScript.

### HLS

```bash
npm install hls.js
```

```tsx
"use client"
import { VideoPlayer } from "bobinejs/react"
import { hlsLoader } from "bobinejs/hls"

<VideoPlayer src="https://example.com/stream.m3u8" loader={hlsLoader} />
```

### Compose your own

```tsx
import { MediaRoot, MediaVideo, MediaSurface, MediaControls, MediaSeek, MediaPlayButton, MediaTime } from "bobinejs/react"

<MediaRoot data-bobine="video" className="aspect-video">
  <MediaVideo src="/clip.mp4" className="bobine-fill" />
  <MediaSurface />
  <MediaControls className="absolute inset-x-3 bottom-3 flex-col">
    <MediaSeek />
    <div className="flex items-center gap-1">
      <MediaPlayButton />
      <MediaTime /> / <MediaTime type="duration" />
    </div>
  </MediaControls>
</MediaRoot>
```

### Types

Every component exports its props type under its own name plus `Props`, so a
wrapper can extend it.

```tsx
import { AudioPlayer, type AudioPlayerProps } from "bobinejs/react"

function EpisodePlayer(props: AudioPlayerProps) {
  return <AudioPlayer showSpeed persistKey="episodes" {...props} />
}
```

## Theming

Set `--bobine-*` custom properties on the player or any ancestor. Each has a
default, and the defaults follow the page's `color-scheme`.

| Token | Paints |
| --- | --- |
| `--bobine-foreground` | Text and icons |
| `--bobine-surface` | The audio player ground |
| `--bobine-muted` | Secondary text |
| `--bobine-border` | The audio player edge |
| `--bobine-accent` | The seek and volume fill |
| `--bobine-accent-foreground` | Text on the accent |
| `--bobine-scrim` | The video ground and control glass |
| `--bobine-scrim-foreground` | Icons and text over video |
| `--bobine-radius` | The corner radius |
| `--bobine-font`, `--bobine-font-mono` | The text and time fonts |

`themes/shadcn.css` maps the tokens onto `--card`, `--card-foreground`,
`--muted-foreground`, `--border`, `--primary`, `--primary-foreground` and
`--radius`. A token you set yourself wins over the theme file.

```css
/* a site with its own tokens */
bobine-video {
  --bobine-accent: var(--gold);
  --bobine-scrim: var(--ink);
  --bobine-radius: 0;
}
```

## Labels

Every control label and announcement can change language. Keys you leave out
stay in English.

```tsx
<VideoPlayer src="/clip.mp4" labels={{ play: "播放", seekValue: (current, duration) => `${current}，共 ${duration}` }} />
```

In HTML, a function label is a template string. The placeholders are
`{current}`, `{duration}`, `{rate}`, `{percent}`, `{seconds}`, `{index}`,
`{number}` (the index plus one) and `{code}`.

```html
<bobine-video labels='{"play": "播放", "seekValue": "{current}，共 {duration}"}'>
  <video src="/clip.mp4" controls playsinline></video>
</bobine-video>
```

## Core

`createMediaStore()` is a dependency-free store you can `attach` to any
`HTMLMediaElement`.

```ts
import { createMediaStore } from "bobinejs"

const store = createMediaStore()
store.attach(document.querySelector("video")!)
store.subscribe(() => console.log(store.getState().currentTime))
```

## Keyboard

| Key | Action |
| --- | --- |
| Space or K | Play or pause |
| J or L | Seek 10 seconds |
| Left or Right arrow | Seek 5 seconds |
| Up or Down arrow | Volume |
| 0–9 | Jump to 0–90% |
| Home or End | Start or end |
| M | Mute |
| C | Captions |
| I | Picture-in-picture |
| F | Fullscreen |

Shortcuts apply only to the focused player.

## Upgrading from 0.2

See the migration table in the
[changelog](https://github.com/SanyamPunia/bobine/blob/main/CHANGELOG.md).

## License

MIT
