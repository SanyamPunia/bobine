"use client"

import * as React from "react"

import {
  createMediaStore,
  formatTime,
  type MediaInfo,
  type MediaSourceLoader,
  type MediaState,
  type MediaStore,
} from "@/lib/media-store"
import { describeMediaError, resolveLabels, type MediaLabels } from "@/lib/media-labels"
import { joinGroup } from "@/lib/media-group"
import {
  createMenuController,
  createRootController,
  createSliderController,
  createSurfaceController,
  stateAttributes,
  upgrade,
  type Handlers,
} from "@/lib/media-behaviors"
import {
  CaptionsIcon,
  CheckIcon,
  EnterFullscreenIcon,
  ExitFullscreenIcon,
  PauseIcon,
  PictureInPictureIcon,
  PlayIcon,
  RetryIcon,
  SeekIcon,
  SettingsIcon,
  VolumeIcon,
} from "@/components/ui/media-icons"

/* ---------------------------------- Setup --------------------------------- */

const MediaContext = React.createContext<MediaStore | null>(null)

type MediaOptions = { tooltips: boolean; hotkeys: boolean; nativeFallback: boolean; labels: MediaLabels }

/** Root options the parts read. */
const MediaOptionsContext = React.createContext<MediaOptions>({
  tooltips: false,
  hotkeys: false,
  nativeFallback: false,
  labels: resolveLabels(),
})

function useMediaStore() {
  const store = React.useContext(MediaContext)
  if (!store) throw new Error("Media components must be rendered inside <MediaRoot>.")
  return store
}

function useMedia<T>(selector: (state: MediaState) => T): T {
  const store = useMediaStore()
  return React.useSyncExternalStore(
    store.subscribe,
    () => selector(store.getState()),
    () => selector(store.getServerState())
  )
}

/** The labels the nearest player uses, for custom controls. */
function useMediaLabels(): MediaLabels {
  return React.useContext(MediaOptionsContext).labels
}

/** Class names, skipping empty ones. The parts style with bobine.css. */
function cx(...names: (string | false | null | undefined)[]) {
  return names.filter(Boolean).join(" ")
}

/* layout effects warn on the server in React 18 */
const useIsomorphicLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect

/** The latest value, for handlers that run after render. */
function useLatest<T>(value: T) {
  const ref = React.useRef(value)
  useIsomorphicLayoutEffect(() => {
    ref.current = value
  })
  return ref
}

/**
 * Runs the caller's handler, then the controller's on the native event, so a
 * caller's preventDefault() reaches the controller's checks.
 */
function chain<E extends React.SyntheticEvent>(theirs: ((event: E) => void) | undefined, ours: Handlers[string]) {
  return (event: E) => {
    theirs?.(event)
    ours?.(event.nativeEvent)
  }
}

/* a fixed arity, so the dependency list is a literal the hooks rules can check */
function useComposedRefs<T>(a: React.Ref<T> | undefined, b: React.Ref<T> | undefined, c?: React.Ref<T>) {
  return React.useCallback((node: T | null) => composeRefs(a, b, c)(node), [a, b, c])
}

/**
 * React 19 calls the returned cleanup. React 18 ignores it and calls the ref
 * with null instead, which sets every ref to null the same way.
 */
function composeRefs<T>(...refs: (React.Ref<T> | undefined)[]) {
  return (node: T | null) => {
    const cleanups = refs.map((ref) => {
      if (typeof ref === "function") return ref(node)
      if (ref) (ref as React.MutableRefObject<T | null>).current = node
    })
    return () => {
      cleanups.forEach((cleanup, i) => {
        const ref = refs[i]
        if (typeof cleanup === "function") cleanup()
        else if (typeof ref === "function") ref(null)
        else if (ref) (ref as React.MutableRefObject<T | null>).current = null
      })
    }
  }
}

/* ---------------------------------- Root ---------------------------------- */

type MediaRootProps = React.ComponentPropsWithoutRef<"div"> & {
  /** Milliseconds of pointer inactivity before controls hide during playback. */
  idleTimeout?: number
  /** Remember volume, mute and speed in localStorage under this key. */
  persistKey?: string
  /** Title, artist and artwork for OS media controls (Media Session API). */
  metadata?: MediaInfo
  /** Enable keyboard shortcuts while focus is inside the player. */
  hotkeys?: boolean
  /** Small labels over the buttons on hover and keyboard focus, with their shortcut. */
  tooltips?: boolean
  /** Text for every control. Keys you leave out stay in English. */
  labels?: Partial<MediaLabels>
  /* players with the same group pause each other, so one plays at a time */
  group?: string
  /**
   * Render the browser's own controls in the server HTML and swap them for
   * the player's on mount, so the media works before JavaScript loads.
   */
  nativeFallback?: boolean
}

const MediaRoot = React.forwardRef<HTMLDivElement, MediaRootProps>(function MediaRoot(
  {
    className,
    idleTimeout = 2000,
    persistKey,
    metadata,
    hotkeys = true,
    tooltips = false,
    labels,
    group,
    nativeFallback = false,
    onPointerMove,
    onPointerDown,
    onPointerLeave,
    onKeyDown,
    ...props
  },
  ref
) {
  const [store] = React.useState(() => createMediaStore({ persistKey }))
  const rootEl = React.useRef<HTMLDivElement>(null)
  const rootRef = useComposedRefs(ref, rootEl, store.setContainer)
  const settings = useLatest({ idleTimeout, hotkeys })
  const [controller] = React.useState(() => createRootController(store, () => settings.current))

  const state = React.useSyncExternalStore(store.subscribe, store.getState, store.getServerState)
  const resolved = React.useMemo(() => resolveLabels(labels), [labels])
  const options = React.useMemo(
    () => ({ tooltips, hotkeys, nativeFallback, labels: resolved }),
    [tooltips, hotkeys, nativeFallback, resolved]
  )

  React.useEffect(() => {
    const root = rootEl.current
    if (!root) return
    return controller.attach(root)
  }, [controller])

  React.useEffect(() => {
    const root = rootEl.current
    const media = store.getMedia()
    if (!nativeFallback || !root || !media) return
    return upgrade(root, media)
  }, [store, nativeFallback])

  React.useEffect(() => {
    const media = store.getMedia()
    if (!group || !media) return
    return joinGroup(group, media)
  }, [store, group])

  const { title, artist, album, artwork } = metadata ?? {}
  const artworkKey = JSON.stringify(artwork ?? null)
  React.useEffect(() => {
    store.setMetadata(title || artist || album ? { title, artist, album, artwork: JSON.parse(artworkKey) ?? undefined } : null)
  }, [store, title, artist, album, artworkKey])

  const attributes = Object.fromEntries(stateAttributes(state).map(([name, on]) => [name, on ? "" : undefined]))

  return (
    <MediaContext.Provider value={store}>
      <MediaOptionsContext.Provider value={options}>
        <div
          ref={rootRef}
          data-slot="media-root"
          data-bobine=""
          data-bobine-ready={nativeFallback ? undefined : ""}
          {...attributes}
          className={cx("group/media", className)}
          onPointerMove={chain(onPointerMove, controller.handlers.pointermove)}
          onPointerDown={chain(onPointerDown, controller.handlers.pointerdown)}
          onPointerLeave={chain(onPointerLeave, controller.handlers.pointerleave)}
          onKeyDown={chain(onKeyDown, controller.handlers.keydown)}
          {...props}
        />
      </MediaOptionsContext.Provider>
    </MediaContext.Provider>
  )
})

/* --------------------------------- Media ---------------------------------- */

type MediaElementProps<T> = T & {
  /** Custom source adapter, e.g. `hlsLoader` from `@/lib/media-hls`. */
  loader?: MediaSourceLoader
}

function useMediaElement<E extends HTMLMediaElement>(
  ref: React.ForwardedRef<E>,
  src: string | undefined,
  loader: MediaSourceLoader | undefined
) {
  const store = useMediaStore()
  const mediaRef = useComposedRefs<E>(ref, store.attach as (el: E | null) => void)

  React.useEffect(() => {
    const media = store.getMedia()
    if (!loader || !src || !media) return
    return loader(media, src) ?? undefined
  }, [store, loader, src])

  return mediaRef
}

type MediaVideoProps = MediaElementProps<React.ComponentPropsWithoutRef<"video">>

const MediaVideo = React.forwardRef<HTMLVideoElement, MediaVideoProps>(function MediaVideo(
  { src, loader, ...props },
  ref
) {
  const mediaRef = useMediaElement(ref, typeof src === "string" ? src : undefined, loader)
  const { nativeFallback } = React.useContext(MediaOptionsContext)
  return (
    <video
      ref={mediaRef}
      data-slot="media-video"
      playsInline
      preload="metadata"
      {...props}
      src={loader ? undefined : src}
      controls={nativeFallback}
    />
  )
})

type MediaAudioProps = MediaElementProps<React.ComponentPropsWithoutRef<"audio">>

const MediaAudio = React.forwardRef<HTMLAudioElement, MediaAudioProps>(function MediaAudio(
  { src, loader, ...props },
  ref
) {
  const mediaRef = useMediaElement(ref, typeof src === "string" ? src : undefined, loader)
  const { nativeFallback } = React.useContext(MediaOptionsContext)
  return (
    <audio
      ref={mediaRef}
      data-slot="media-audio"
      preload="metadata"
      {...props}
      src={loader ? undefined : src}
      controls={nativeFallback}
    />
  )
})

/* -------------------------------- Controls -------------------------------- */

type MediaTooltipAlign = "start" | "center" | "end"

/**
 * The label over a control. Decorative: the control already carries the same
 * text as its accessible name.
 */
function MediaTooltip({ label, shortcut, align = "center" }: { label: React.ReactNode; shortcut?: string; align?: MediaTooltipAlign }) {
  const { tooltips, hotkeys } = React.useContext(MediaOptionsContext)
  if (!tooltips || !label) return null
  return (
    <span aria-hidden="true" data-slot="media-tooltip" data-align={align} className="bobine-tooltip">
      {label}
      {hotkeys && shortcut && <kbd>{shortcut}</kbd>}
    </span>
  )
}

type MediaButtonProps = React.ComponentPropsWithoutRef<"button"> & {
  /** Tooltip text, shown when the root has `tooltips`. `false` hides it. */
  tooltip?: React.ReactNode
  /** Shortcut shown beside the tooltip when the root has `hotkeys`. */
  shortcut?: string
  /** Pin the tooltip to an edge for buttons at either end of a bar. */
  tooltipAlign?: MediaTooltipAlign
}

const MediaButton = React.forwardRef<HTMLButtonElement, MediaButtonProps>(function MediaButton(
  { className, type = "button", tooltip, shortcut, tooltipAlign, children, ...props },
  ref
) {
  return (
    <button ref={ref} type={type} data-slot="media-button" className={cx("bobine-button", className)} {...props}>
      {children}
      <MediaTooltip label={tooltip} shortcut={shortcut} align={tooltipAlign} />
    </button>
  )
})

function IconSwap({ show, a, b }: { show: "a" | "b"; a: React.ReactNode; b: React.ReactNode }) {
  return (
    <span className="bobine-swap">
      <span data-on={show === "a" || undefined}>{a}</span>
      <span data-on={show === "b" || undefined}>{b}</span>
    </span>
  )
}

const MediaPlayButton = React.forwardRef<HTMLButtonElement, MediaButtonProps>(function MediaPlayButton(
  { onClick, className, ...props },
  ref
) {
  const store = useMediaStore()
  const labels = useMediaLabels()
  const paused = useMedia((s) => s.paused)
  const hasSource = useMedia((s) => s.hasSource)
  const label = paused ? labels.play : labels.pause
  return (
    <MediaButton
      ref={ref}
      aria-label={label}
      tooltip={label}
      shortcut="K"
      disabled={!hasSource}
      className={cx("bobine-play", className)}
      onClick={(event) => {
        onClick?.(event)
        void store.toggle()
      }}
      {...props}
    >
      <IconSwap show={paused ? "a" : "b"} a={<PlayIcon />} b={<PauseIcon />} />
    </MediaButton>
  )
})

const MediaMuteButton = React.forwardRef<HTMLButtonElement, MediaButtonProps>(function MediaMuteButton(
  { onClick, className, ...props },
  ref
) {
  const store = useMediaStore()
  const labels = useMediaLabels()
  const muted = useMedia((s) => s.muted || s.volume === 0)
  const label = muted ? labels.unmute : labels.mute
  return (
    <MediaButton
      ref={ref}
      aria-label={label}
      tooltip={label}
      shortcut="M"
      className={cx("bobine-mute", className)}
      onClick={(event) => {
        onClick?.(event)
        store.toggleMute()
      }}
      {...props}
    >
      <VolumeIcon muted={muted} />
    </MediaButton>
  )
})

const MediaFullscreenButton = React.forwardRef<HTMLButtonElement, MediaButtonProps>(function MediaFullscreenButton(
  { onClick, className, ...props },
  ref
) {
  const store = useMediaStore()
  const labels = useMediaLabels()
  const fullscreen = useMedia((s) => s.fullscreen)
  return (
    <MediaButton
      ref={ref}
      aria-label={fullscreen ? labels.exitFullscreen : labels.enterFullscreen}
      tooltip={fullscreen ? labels.exitFullscreen : labels.fullscreen}
      shortcut="F"
      className={cx("bobine-fullscreen", className)}
      onClick={(event) => {
        onClick?.(event)
        void store.toggleFullscreen()
      }}
      {...props}
    >
      <IconSwap show={fullscreen ? "b" : "a"} a={<EnterFullscreenIcon />} b={<ExitFullscreenIcon />} />
    </MediaButton>
  )
})

const subscribeNoop = () => () => {}

const MediaPictureInPictureButton = React.forwardRef<HTMLButtonElement, MediaButtonProps>(
  function MediaPictureInPictureButton({ onClick, className, ...props }, ref) {
    const store = useMediaStore()
    const labels = useMediaLabels()
    const active = useMedia((s) => s.pictureInPicture)
    const supported = React.useSyncExternalStore(
      subscribeNoop,
      () => "pictureInPictureEnabled" in document && document.pictureInPictureEnabled,
      () => false
    )
    if (!supported) return null
    return (
      <MediaButton
        ref={ref}
        aria-label={active ? labels.exitPictureInPicture : labels.enterPictureInPicture}
        aria-pressed={active}
        tooltip={active ? labels.exitPictureInPicture : labels.pictureInPicture}
        shortcut="I"
        className={cx("bobine-pip", className)}
        onClick={(event) => {
          onClick?.(event)
          void store.togglePictureInPicture()
        }}
        {...props}
      >
        <PictureInPictureIcon />
      </MediaButton>
    )
  }
)

type MediaPlaybackRateButtonProps = MediaButtonProps & {
  /** Speeds a click cycles through, in order. */
  rates?: number[]
}

const MediaPlaybackRateButton = React.forwardRef<HTMLButtonElement, MediaPlaybackRateButtonProps>(
  function MediaPlaybackRateButton({ rates = [1, 1.25, 1.5, 2, 0.75], className, style, onClick, ...props }, ref) {
    const store = useMediaStore()
    const labels = useMediaLabels()
    const rate = useMedia((s) => s.playbackRate)

    /**
     * Sized for the longest label, so cycling 1x to 0.75x never moves the
     * controls beside it. The font is mono, so characters measure exactly. A
     * variable rather than an inline width, so a width class still overrides it.
     */
    const chars = Math.max(...[...rates, rate].map((r) => `${r}×`.length))
    return (
      <MediaButton
        ref={ref}
        aria-label={labels.speedValue(rate)}
        tooltip={labels.playbackSpeed}
        dir="ltr"
        className={cx("bobine-rate", className)}
        style={{ "--bobine-rate-width": `calc(${chars}ch + 0.75rem)`, ...style } as React.CSSProperties}
        onClick={(event) => {
          onClick?.(event)
          const index = rates.indexOf(rate)
          store.setPlaybackRate(rates[(index + 1) % rates.length])
        }}
        {...props}
      >
        {`${rate}×`}
      </MediaButton>
    )
  }
)

/**
 * Bar that reveals while the pointer is active, playback is paused, or
 * keyboard focus is inside the player.
 */
type MediaControlsProps = React.ComponentPropsWithoutRef<"div">

const MediaControls = React.forwardRef<HTMLDivElement, MediaControlsProps>(function MediaControls(
  { className, ...props },
  ref
) {
  return <div ref={ref} data-slot="media-controls" className={cx("bobine-controls", className)} {...props} />
})

/* --------------------------------- Surface -------------------------------- */

type MediaSurfaceProps = React.ComponentPropsWithoutRef<"button"> & {
  /** Seconds a double-tap on either half seeks by. 0 disables it. */
  doubleTapSeek?: number
  /** Double-click with a mouse toggles fullscreen. */
  doubleClickFullscreen?: boolean
  /** Classes for the "±10s" bubble shown after a double-tap seek. */
  indicatorClassName?: string
}

/**
 * Full-bleed click target under the controls. Click toggles playback; on touch,
 * the first tap reveals controls and a double-tap on either half seeks.
 */
const MediaSurface = React.forwardRef<HTMLButtonElement, MediaSurfaceProps>(function MediaSurface(
  {
    className,
    doubleTapSeek = 10,
    doubleClickFullscreen = true,
    indicatorClassName,
    onClick,
    onDoubleClick,
    onPointerDown,
    children,
    ...props
  },
  ref
) {
  const store = useMediaStore()
  const labels = useMediaLabels()
  const paused = useMedia((s) => s.paused)
  const surfaceEl = React.useRef<HTMLButtonElement>(null)
  const surfaceRef = useComposedRefs(ref, surfaceEl)
  const settings = useLatest({ doubleTapSeek, doubleClickFullscreen })
  const latestLabels = useLatest(labels)
  const [controller] = React.useState(() =>
    createSurfaceController(store, () => settings.current, () => latestLabels.current)
  )

  React.useEffect(() => {
    const surface = surfaceEl.current
    if (!surface) return
    return controller.attach(surface)
  }, [controller])

  return (
    <button
      ref={surfaceRef}
      type="button"
      data-slot="media-surface"
      aria-label={paused ? labels.play : labels.pause}
      className={cx("bobine-surface", className)}
      onPointerDown={chain(onPointerDown, controller.handlers.pointerdown)}
      onClick={chain(onClick, controller.handlers.click)}
      onDoubleClick={chain(onDoubleClick, controller.handlers.dblclick)}
      {...props}
    >
      {doubleTapSeek > 0 && (
        <span aria-hidden="true" className="bobine-seek-indicators">
          {(["back", "forward"] as const).map((side) => (
            <span key={side} data-seek-indicator={side} className={cx("bobine-seek-indicator", indicatorClassName)}>
              <SeekIcon direction={side} />

              {/* the surface controller writes the amount */}
              <span data-seek-amount="" />
            </span>
          ))}
        </span>
      )}
      {children}
    </button>
  )
})

/* --------------------------------- Sliders -------------------------------- */

type MediaSeekProps = Omit<React.ComponentPropsWithoutRef<"div">, "children"> & {
  /** Seconds moved per arrow key press. */
  step?: number
  /** Show a time tooltip while hovering. */
  preview?: boolean
  previewClassName?: string
}

function useSlider(kind: "seek" | "volume", settings: { step?: number; orientation?: "horizontal" | "vertical" }) {
  const store = useMediaStore()
  const labels = useMediaLabels()
  const el = React.useRef<HTMLDivElement>(null)
  const latest = useLatest(settings)
  const latestLabels = useLatest(labels)
  const [controller] = React.useState(() =>
    createSliderController(store, kind, () => latest.current, () => latestLabels.current)
  )

  React.useEffect(() => {
    const node = el.current
    if (!node) return
    return controller.attach(node)
  }, [controller])

  /* new labels change the announced text */
  React.useEffect(() => controller.refresh(), [controller, labels])

  return { el, controller, labels }
}

const MediaSeek = React.forwardRef<HTMLDivElement, MediaSeekProps>(function MediaSeek(
  { className, step = 5, preview = true, previewClassName, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onPointerLeave, onKeyDown, ...props },
  ref
) {
  const { el, controller, labels } = useSlider("seek", { step })
  const sliderRef = useComposedRefs(ref, el)
  const { handlers } = controller
  return (
    <div
      ref={sliderRef}
      role="slider"
      tabIndex={0}
      aria-label={labels.seek}
      aria-valuemin={0}
      aria-valuemax={0}

      /* starting values for the server HTML. The controller writes the live
         ones, so playback never re-renders this part */
      aria-valuenow={0}
      data-slot="media-seek"
      className={cx("bobine-slider bobine-seek", className)}
      onPointerDown={chain(onPointerDown, handlers.pointerdown)}
      onPointerMove={chain(onPointerMove, handlers.pointermove)}
      onPointerUp={chain(onPointerUp, handlers.pointerup)}
      onPointerCancel={chain(onPointerCancel, handlers.pointercancel)}
      onPointerLeave={chain(onPointerLeave, handlers.pointerleave)}
      onKeyDown={chain(onKeyDown, handlers.keydown)}
      {...props}
    >
      <span className="bobine-slider-track">
        <span data-buffer="" />
        <span data-fill="" />
      </span>
      <span className="bobine-slider-ring" />
      {preview && <span aria-hidden="true" data-preview="" hidden className={cx("bobine-seek-preview", previewClassName)} />}
    </div>
  )
})

type MediaVolumeProps = Omit<React.ComponentPropsWithoutRef<"div">, "children"> & {
  /** "vertical" fills from the bottom, for a slider in a popover. */
  orientation?: "horizontal" | "vertical"
}

const MediaVolume = React.forwardRef<HTMLDivElement, MediaVolumeProps>(function MediaVolume(
  { orientation = "horizontal", className, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onKeyDown, ...props },
  ref
) {
  const { el, controller, labels } = useSlider("volume", { orientation })
  const sliderRef = useComposedRefs(ref, el)
  const { handlers } = controller
  return (
    <div
      ref={sliderRef}
      role="slider"
      tabIndex={0}
      aria-label={labels.volume}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={100}
      aria-orientation={orientation}
      data-slot="media-volume"
      className={cx("bobine-slider bobine-volume", className)}
      onPointerDown={chain(onPointerDown, handlers.pointerdown)}
      onPointerMove={chain(onPointerMove, handlers.pointermove)}
      onPointerUp={chain(onPointerUp, handlers.pointerup)}
      onPointerCancel={chain(onPointerCancel, handlers.pointercancel)}
      onKeyDown={chain(onKeyDown, handlers.keydown)}
      {...props}
    >
      <span className="bobine-slider-track">
        <span data-fill="" />
      </span>
      <span className="bobine-slider-ring" />
    </div>
  )
})

/* ---------------------------------- Time ---------------------------------- */

type MediaTimeProps = React.ComponentPropsWithoutRef<"span"> & {
  type?: "current" | "duration" | "remaining"
  /** Click to show remaining time and back. "remaining" swaps with elapsed. */
  toggle?: boolean
}

const MediaTime = React.forwardRef<HTMLSpanElement, MediaTimeProps>(function MediaTime(
  { type = "current", toggle = false, className, ...props },
  ref
) {
  const labels = useMediaLabels()
  const [picked, setPicked] = React.useState(type)
  const shown = toggle ? picked : type
  const duration = useMedia((s) => s.duration)

  /**
   * Elapsed rounds down and remaining rounds up, so the two add up to the
   * duration. A clip under a second shows 0:01, not 0:00.
   */
  const value = useMedia((s) => {
    if (shown === "duration") return Math.floor(s.duration) || Math.ceil(s.duration)
    if (shown === "remaining") return Math.ceil(Math.max(s.duration - s.currentTime, 0))
    return Math.floor(s.currentTime)
  })
  const time = formatTime(value, duration)
  const text = shown === "remaining" ? `-${time}` : time
  const other = type === "remaining" ? "current" : "remaining"
  const next = shown === type ? other : type
  const name = { current: labels.timeElapsed, duration: labels.duration, remaining: labels.timeRemaining }[shown]
  const show = { current: labels.showElapsed, duration: labels.showDuration, remaining: labels.showRemaining }[next]

  return (
    <span ref={ref} data-slot="media-time" dir="ltr" className={cx("bobine-time", className)} {...props}>
      {toggle ? (
        <button type="button" aria-label={`${name} ${time}`} onClick={() => setPicked(next)} className="bobine-time-toggle">
          {text}
          <MediaTooltip label={show} />
        </button>
      ) : (
        text
      )}
    </span>
  )
})

/* --------------------------------- Loading -------------------------------- */

type MediaLoadingProps = React.ComponentPropsWithoutRef<"span">

/** Buffering ring. The stylesheet shows it while playback waits for data. */
const MediaLoading = React.forwardRef<HTMLSpanElement, MediaLoadingProps>(function MediaLoading(
  { className, ...props },
  ref
) {
  const labels = useMediaLabels()
  const waiting = useMedia((s) => s.waiting && !s.paused)
  return (
    <span
      ref={ref}
      role="status"
      aria-label={waiting ? labels.loading : undefined}
      data-slot="media-loading"
      className={cx("bobine-loading", className)}
      {...props}
    />
  )
})

/* -------------------------------- Captions -------------------------------- */

/**
 * Renders active caption cues. Native rendering is disabled so cues can be
 * styled and can slide above the controls when they appear.
 */
type MediaCaptionsProps = React.ComponentPropsWithoutRef<"div">

const emptyCues: string[] = []

const MediaCaptions = React.forwardRef<HTMLDivElement, MediaCaptionsProps>(function MediaCaptions(
  { className, ...props },
  ref
) {
  const cues = useMedia((s) => (s.textTrack === -1 ? emptyCues : s.cues))
  if (!cues.length) return null
  return (
    <div ref={ref} data-slot="media-captions" className={cx("bobine-captions", className)} {...props}>
      {cues.map((cue, i) => (
        <span key={`${i}-${cue}`} dir="auto">
          {cue}
        </span>
      ))}
    </div>
  )
})

const MediaCaptionsButton = React.forwardRef<HTMLButtonElement, MediaButtonProps>(function MediaCaptionsButton(
  { onClick, className, ...props },
  ref
) {
  const store = useMediaStore()
  const labels = useMediaLabels()
  const available = useMedia((s) => s.textTracks.length > 0)
  const on = useMedia((s) => s.textTrack !== -1)
  if (!available) return null
  return (
    <MediaButton
      ref={ref}
      aria-label={labels.captions}
      aria-pressed={on}
      tooltip={on ? labels.captionsOff : labels.captions}
      shortcut="C"
      className={cx("bobine-captions-button", className)}
      onClick={(event) => {
        onClick?.(event)
        store.toggleCaptions()
      }}
      {...props}
    >
      <CaptionsIcon active={on} />
    </MediaButton>
  )
})

/* -------------------------------- Settings -------------------------------- */

type MediaSettingsProps = Omit<React.ComponentPropsWithoutRef<"div">, "children"> & {
  rates?: number[]
  /** Classes for the floating panel. */
  panelClassName?: string
}

/**
 * Popover with playback speed and caption track choices. Arrow keys move
 * between options; Escape or a click outside closes it.
 */
const MediaSettings = React.forwardRef<HTMLDivElement, MediaSettingsProps>(function MediaSettings(
  { rates = [0.5, 0.75, 1, 1.25, 1.5, 2], className, panelClassName, ...props },
  ref
) {
  const store = useMediaStore()
  const labels = useMediaLabels()
  const rate = useMedia((s) => s.playbackRate)
  const tracks = useMedia((s) => s.textTracks)
  const textTrack = useMedia((s) => s.textTrack)
  const rootEl = React.useRef<HTMLDivElement>(null)
  const settingsRef = useComposedRefs(ref, rootEl)
  const triggerEl = React.useRef<HTMLButtonElement>(null)
  const panelEl = React.useRef<HTMLDivElement>(null)
  const panelId = React.useId()
  const [menu] = React.useState(createMenuController)

  React.useEffect(() => {
    const root = rootEl.current
    const trigger = triggerEl.current
    const panel = panelEl.current
    if (!root || !trigger || !panel) return
    return menu.attach({ root, trigger, panel })
  }, [menu])

  const option = (label: string, checked: boolean, select: () => void) => (
    <button
      key={label}
      type="button"
      role="menuitemradio"
      aria-checked={checked}
      tabIndex={checked ? 0 : -1}
      onClick={select}
      className="bobine-menu-item"
    >
      <span dir="auto">{label}</span>
      <CheckIcon />
    </button>
  )

  return (
    <div ref={settingsRef} data-slot="media-settings" className={cx("bobine-settings", className)} {...props}>
      <MediaButton
        ref={triggerEl}
        aria-label={labels.settings}
        tooltip={labels.settings}
        aria-haspopup="menu"
        onClick={menu.triggerHandlers.click}
      >
        <SettingsIcon className="bobine-settings-icon" />
      </MediaButton>
      <div
        ref={panelEl}
        id={panelId}
        role="menu"
        aria-label={labels.playbackSettings}
        hidden
        className={cx("bobine-menu", panelClassName)}
        onClick={chain(undefined, menu.panelHandlers.click)}
        onKeyDown={chain(undefined, menu.panelHandlers.keydown)}
      >
        <div data-menu-list="" className="bobine-menu-list">
          <div role="group" aria-label={labels.speed} className="bobine-menu-group">
            <span className="bobine-menu-label">{labels.speed}</span>
            <div className="bobine-menu-grid">
              {rates.map((r) => (
                <button
                  key={r}
                  type="button"
                  role="menuitemradio"
                  aria-checked={rate === r}
                  aria-label={r === 1 ? labels.normalSpeed : labels.speedOption(r)}
                  tabIndex={rate === r ? 0 : -1}
                  onClick={() => store.setPlaybackRate(r)}
                  className="bobine-menu-rate"
                >
                  {`${r}×`}
                </button>
              ))}
            </div>
          </div>
          {tracks.length > 0 && (
            <div role="group" aria-label={labels.captions} className="bobine-menu-group">
              <span className="bobine-menu-label">{labels.captions}</span>
              {option(labels.off, textTrack === -1, () => store.setTextTrack(-1))}
              {tracks.map((track, i) => option(track.label || labels.track(i), textTrack === i, () => store.setTextTrack(i)))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
})

/* ---------------------------------- Error --------------------------------- */

type MediaErrorMessageProps = Omit<React.ComponentPropsWithoutRef<"div">, "children"> & {
  /** Override the default message for a given MediaError. */
  message?: (error: MediaError) => React.ReactNode
}

const MediaErrorMessage = React.forwardRef<HTMLDivElement, MediaErrorMessageProps>(function MediaErrorMessage(
  { className, message, ...props },
  ref
) {
  const store = useMediaStore()
  const labels = useMediaLabels()
  const error = useMedia((s) => s.error)
  if (!error) return null
  return (
    <div ref={ref} role="alert" data-slot="media-error" className={cx("bobine-error", className)} {...props}>
      <p>{message ? message(error) : describeMediaError(error, labels)}</p>
      <button type="button" onClick={() => store.retry()} className="bobine-retry">
        <RetryIcon />
        {labels.retry}
      </button>
    </div>
  )
})

export {
  MediaRoot,
  MediaVideo,
  MediaAudio,
  MediaSurface,
  MediaCaptions,
  MediaCaptionsButton,
  MediaSettings,
  MediaErrorMessage,
  MediaControls,
  MediaButton,
  MediaPlayButton,
  MediaMuteButton,
  MediaFullscreenButton,
  MediaPictureInPictureButton,
  MediaPlaybackRateButton,
  MediaSeek,
  MediaVolume,
  MediaTime,
  MediaLoading,
  useMedia,
  useMediaStore,
  useMediaLabels,
  cx,
}
export type {
  MediaSourceLoader,
  MediaRootProps,
  MediaVideoProps,
  MediaAudioProps,
  MediaSurfaceProps,
  MediaControlsProps,
  MediaButtonProps,
  MediaTooltipAlign,
  MediaPlaybackRateButtonProps,
  MediaSeekProps,
  MediaVolumeProps,
  MediaTimeProps,
  MediaLoadingProps,
  MediaCaptionsProps,
  MediaSettingsProps,
  MediaErrorMessageProps,
  MediaLabels,
}
