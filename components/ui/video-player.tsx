"use client"

import * as React from "react"

import type { MediaInfo, MediaSourceLoader } from "@/lib/media-store"
import type { MediaLabels } from "@/lib/media-labels"
import { PlayIcon } from "@/components/ui/media-icons"
import {
  cx,
  MediaCaptions,
  MediaCaptionsButton,
  MediaControls,
  MediaErrorMessage,
  MediaFullscreenButton,
  MediaLoading,
  MediaMuteButton,
  MediaPictureInPictureButton,
  MediaPlayButton,
  MediaRoot,
  MediaSeek,
  MediaSettings,
  MediaSurface,
  MediaTime,
  MediaVideo,
  MediaVolume,
} from "@/components/ui/media"

type VideoTrack = {
  src: string
  label: string
  srcLang: string
  kind?: "captions" | "subtitles"
  default?: boolean
}

type VideoPlayerProps = Omit<React.ComponentPropsWithoutRef<"video">, "controls"> & {
  /** Classes for the outer frame. `className` targets the <video> element. */
  frameClassName?: string
  /** WebVTT caption or subtitle files. */
  tracks?: VideoTrack[]
  /** Adapter for sources the browser can't play natively, e.g. HLS. */
  loader?: MediaSourceLoader
  /** Shown in OS media controls and lock screens. */
  metadata?: MediaInfo
  /** Remember volume, mute and speed under this localStorage key. */
  persistKey?: string
  /** Small labels with shortcuts over the controls on hover and focus. On by default. */
  tooltips?: boolean
  /** Text for every control. Keys you leave out stay in English. */
  labels?: Partial<MediaLabels>
  /** Players with the same group name pause each other. */
  group?: string
  /** Keep the browser's controls in the server HTML until the player mounts. */
  nativeFallback?: boolean
}

const VideoPlayer = React.forwardRef<HTMLVideoElement, VideoPlayerProps>(function VideoPlayer(
  {
    className,
    frameClassName,
    tracks,
    loader,
    metadata,
    persistKey,
    tooltips = true,
    labels,
    group,
    nativeFallback,
    children,
    crossOrigin,
    ...props
  },
  ref
) {
  return (
    <MediaRoot
      data-bobine="video"
      persistKey={persistKey}
      metadata={metadata}
      tooltips={tooltips}
      labels={labels}
      group={group}
      nativeFallback={nativeFallback}
      className={frameClassName}
    >
      <MediaVideo
        ref={ref}
        className={cx("bobine-fill", className)}
        loader={loader}
        crossOrigin={crossOrigin ?? (tracks?.length ? "anonymous" : undefined)}
        {...props}
      >
        {tracks?.map((track) => (
          <track
            key={track.src}
            src={track.src}
            label={track.label}
            srcLang={track.srcLang}
            kind={track.kind ?? "subtitles"}
            default={track.default}
          />
        ))}
        {children}
      </MediaVideo>

      <MediaSurface indicatorClassName="bobine-glass" />

      <span aria-hidden="true" className="bobine-big-play">
        <PlayIcon />
      </span>

      <span className="bobine-center">
        <MediaLoading />
      </span>

      <MediaCaptions />

      <span aria-hidden="true" className="bobine-gradient" />

      {/* the bar stays left to right in RTL pages, like the seek math */}
      <MediaControls dir="ltr">
        <MediaPlayButton tooltipAlign="start" />
        <MediaSeek />
        <MediaTime type="remaining" toggle />

        {/* a vertical slider above mute, so opening it never squeezes the
            seek bar */}
        <div className="bobine-volume-menu">
          {/* no tooltip: the volume popover opens in the same spot */}
          <MediaMuteButton tooltip={false} />
          <div className="bobine-volume-popover">
            <div className="bobine-volume-panel bobine-glass">
              <MediaVolume orientation="vertical" />
            </div>
          </div>
        </div>

        <MediaCaptionsButton />
        <MediaSettings panelClassName="bobine-glass" />
        <MediaPictureInPictureButton tooltipAlign="end" />
        <MediaFullscreenButton tooltipAlign="end" />
      </MediaControls>

      <MediaErrorMessage />
    </MediaRoot>
  )
})

export { VideoPlayer, type VideoPlayerProps, type VideoTrack }
