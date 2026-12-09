import { formatTime } from "@/lib/media-store"

/**
 * Every string a player shows or announces. Pass a partial object to a player
 * to translate it. Keys you leave out keep the English default.
 */
export type MediaLabels = {
  play: string
  pause: string
  mute: string
  unmute: string
  enterFullscreen: string
  exitFullscreen: string
  /** Tooltip of the fullscreen button while it is off. */
  fullscreen: string
  enterPictureInPicture: string
  exitPictureInPicture: string
  /** Tooltip of the picture-in-picture button while it is off. */
  pictureInPicture: string
  captions: string
  captionsOff: string
  settings: string
  playbackSettings: string
  speed: string
  playbackSpeed: string
  normalSpeed: string
  off: string
  seek: string
  volume: string
  loading: string
  retry: string
  timeElapsed: string
  timeRemaining: string
  duration: string
  showElapsed: string
  showRemaining: string
  showDuration: string
  /** Name of a speed option, such as "1.5× speed". */
  speedOption: (rate: number) => string
  /** Accessible name of the speed toggle, such as "Playback speed 1x". */
  speedValue: (rate: number) => string
  /** `aria-valuetext` of the seek slider. Times arrive formatted. */
  seekValue: (current: string, duration: string) => string
  /** `aria-valuetext` of the volume slider, from 0 to 100. */
  volumeValue: (percent: number) => string
  /** Bubble after a double-tap seek. */
  seekAmount: (seconds: number) => string
  /** Name of a caption track that has no label or language. */
  track: (index: number) => string
  /** Message for a MediaError code (1 to 4), or 0 for an unknown error. */
  error: (code: number) => string
}

const errors: Record<number, string> = {
  1: "Playback was aborted.",
  2: "A network error stopped the download.",
  3: "This media could not be decoded.",
  4: "This media couldn't be loaded.",
}

export const defaultLabels: MediaLabels = {
  play: "Play",
  pause: "Pause",
  mute: "Mute",
  unmute: "Unmute",
  enterFullscreen: "Enter fullscreen",
  exitFullscreen: "Exit fullscreen",
  fullscreen: "Fullscreen",
  enterPictureInPicture: "Enter picture in picture",
  exitPictureInPicture: "Exit picture in picture",
  pictureInPicture: "Picture in picture",
  captions: "Captions",
  captionsOff: "Captions off",
  settings: "Settings",
  playbackSettings: "Playback settings",
  speed: "Speed",
  playbackSpeed: "Playback speed",
  normalSpeed: "Normal speed",
  off: "Off",
  seek: "Seek",
  volume: "Volume",
  loading: "Loading",
  retry: "Try again",
  timeElapsed: "Time elapsed",
  timeRemaining: "Time remaining",
  duration: "Duration",
  showElapsed: "Show elapsed",
  showRemaining: "Show remaining",
  showDuration: "Show duration",
  speedOption: (rate) => `${rate}× speed`,
  speedValue: (rate) => `Playback speed ${rate}x`,
  seekValue: (current, duration) => `${current} of ${duration}`,
  volumeValue: (percent) => `${percent}%`,
  seekAmount: (seconds) => `${seconds}s`,
  track: (index) => `Track ${index + 1}`,
  error: (code) => errors[code] ?? "Something went wrong during playback.",
}

/** The defaults with `labels` laid over them. */
export function resolveLabels(labels?: Partial<MediaLabels> | null): MediaLabels {
  return labels ? { ...defaultLabels, ...labels } : defaultLabels
}

/** The seek slider's `aria-valuetext`, with every time in the same fields. */
export function seekValueText(labels: MediaLabels, current: number, duration: number): string {
  return labels.seekValue(formatTime(current, duration), formatTime(duration))
}

/** Message for a MediaError, in the given labels' language. */
export function describeMediaError(error: MediaError | null, labels: MediaLabels = defaultLabels): string {
  return labels.error(error?.code ?? 0)
}

/* the placeholders each function key accepts in a template string */
const templateArgs: Record<string, string[]> = {
  speedOption: ["rate"],
  speedValue: ["rate"],
  seekValue: ["current", "duration"],
  volumeValue: ["percent"],
  seekAmount: ["seconds"],
  track: ["index"],
  error: ["code"],
}

/**
 * Labels from plain data, such as a JSON attribute. A function key takes a
 * template string: `"{current} / {duration}"`. In `track`, `{number}` is the
 * index plus one. An unknown placeholder stays as written. Keys that are not
 * labels, and values of the wrong type, are dropped.
 */
export function labelsFromData(data: Record<string, unknown>): Partial<MediaLabels> {
  const labels: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== "string" || !(key in defaultLabels)) continue
    const args = templateArgs[key]
    if (!args) {
      labels[key] = value
      continue
    }
    labels[key] = (...values: (string | number)[]) => {
      const named: Record<string, string> = {}
      args.forEach((name, i) => (named[name] = String(values[i])))
      if (key === "track") named.number = String(Number(values[0]) + 1)
      return value.replace(/\{(\w+)\}/g, (match, name: string) => named[name] ?? match)
    }
  }
  return labels as Partial<MediaLabels>
}
