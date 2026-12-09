"use client"

import * as React from "react"

import type { MediaInfo, MediaSourceLoader } from "@/lib/media-store"
import type { MediaLabels } from "@/lib/media-labels"
import {
  MediaAudio,
  MediaErrorMessage,
  MediaLoading,
  MediaMuteButton,
  MediaPlayButton,
  MediaPlaybackRateButton,
  MediaRoot,
  MediaSeek,
  MediaTime,
  MediaVolume,
} from "@/components/ui/media"

type AudioPlayerProps = Omit<React.ComponentPropsWithoutRef<"audio">, "controls" | "title"> & {
  title?: React.ReactNode
  description?: React.ReactNode
  /** Cover image shown beside the controls and in OS media controls. */
  artwork?: string
  /** Show a playback speed toggle. Useful for podcasts and voice notes. */
  showSpeed?: boolean
  /** Small labels with shortcuts over the controls on hover and focus. On by default. */
  tooltips?: boolean
  /** Classes for the outer frame. `className` targets the <audio> element. */
  frameClassName?: string
  /** Adapter for sources the browser can't play natively, e.g. HLS. */
  loader?: MediaSourceLoader
  /** Overrides metadata derived from `title`, `description` and `artwork`. */
  metadata?: MediaInfo
  /** Remember volume, mute and speed under this localStorage key. */
  persistKey?: string
  /** Text for every control. Keys you leave out stay in English. */
  labels?: Partial<MediaLabels>
  /** Players with the same group name pause each other. */
  group?: string
  /** Keep the browser's controls in the server HTML until the player mounts. */
  nativeFallback?: boolean
}

const AudioPlayer = React.forwardRef<HTMLAudioElement, AudioPlayerProps>(function AudioPlayer(
  {
    title,
    description,
    artwork,
    showSpeed,
    tooltips = true,
    className,
    frameClassName,
    loader,
    metadata,
    persistKey,
    labels,
    group,
    nativeFallback,
    ...props
  },
  ref
) {
  const sessionInfo =
    metadata ??
    (typeof title === "string"
      ? {
          title,
          artist: typeof description === "string" ? description : undefined,
          artwork: artwork ? [{ src: artwork }] : undefined,
        }
      : undefined)

  const hasInfo = Boolean(title || description)

  /* the src that failed to load, so a new artwork gets a fresh try */
  const [failedArtwork, setFailedArtwork] = React.useState<string | null>(null)
  const showArtwork = artwork && failedArtwork !== artwork

  return (
    <MediaRoot
      data-bobine="audio"
      data-has-info={hasInfo ? "" : undefined}
      persistKey={persistKey}
      metadata={sessionInfo}
      tooltips={tooltips}
      labels={labels}
      group={group}
      nativeFallback={nativeFallback}
      className={frameClassName}
    >
      <MediaAudio ref={ref} className={className} loader={loader} {...props} />

      <div className="bobine-audio-lead">
        <span>
          {showArtwork ? (
            <span className="bobine-artwork">
              {/* a plain img, because the players do not depend on Next.js */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={artwork}
                alt=""
                draggable={false}
                onError={() => setFailedArtwork(artwork)}

                /* a server-rendered image can fail before hydration, when no
                   onError is attached yet */
                ref={(img) => {
                  if (img?.complete && img.naturalWidth === 0) setFailedArtwork(artwork)
                }}
              />
              <MediaPlayButton tooltipAlign="start" />
            </span>
          ) : (
            <MediaPlayButton tooltipAlign="start" className="bobine-audio-play" />
          )}

          {/* while the stream buffers: a ring around the round button, or a
              spinner on the cover, since a spinning square would look broken */}
          <MediaLoading />
        </span>
      </div>

      {hasInfo && (
        <div className="bobine-audio-info">
          {/* the full text sits in a title for when either one truncates */}
          {title && (
            <span dir="auto" title={typeof title === "string" ? title : undefined} className="bobine-audio-title">
              {title}
            </span>
          )}
          {description && (
            <span dir="auto" title={typeof description === "string" ? description : undefined} className="bobine-audio-description">
              {description}
            </span>
          )}
        </div>
      )}

      <div dir="ltr" className="bobine-audio-row">
        <MediaTime />
        <MediaSeek />
        <MediaTime type="duration" toggle />
      </div>

      <div className="bobine-audio-end">
        {showSpeed && <MediaPlaybackRateButton rates={[1, 1.5, 2, 0.75]} />}

        {/* a vertical slider above mute */}
        <div className="bobine-volume-menu">
          {/* no tooltip: the volume popover opens in the same spot */}
          <MediaMuteButton tooltip={false} />
          <div className="bobine-volume-popover">
            <div className="bobine-volume-panel">
              <MediaVolume orientation="vertical" />
            </div>
          </div>
        </div>
      </div>

      <MediaErrorMessage />
    </MediaRoot>
  )
})

export { AudioPlayer, type AudioPlayerProps }
