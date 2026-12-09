import * as React from "react"

import { iconAttributes, iconDefs, type IconName } from "@/lib/media-icons"

export type MediaIconProps = React.ComponentPropsWithoutRef<"svg">

/* the shared markup's attribute names, as React props */
const reactName: Record<string, string> = {
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
}

function Icon({ icon, ...props }: MediaIconProps & { icon: IconName }) {
  const id = `bobine-${React.useId().replace(/[^\w-]/g, "")}`
  const attrs = Object.fromEntries(Object.entries(iconAttributes(icon)).map(([key, value]) => [reactName[key] ?? key, value]))

  /* the body is static markup from lib/media-icons.ts, never user input */
  return <svg {...attrs} {...props} dangerouslySetInnerHTML={{ __html: iconDefs[icon].body(id) }} />
}

export function PlayIcon(props: MediaIconProps) {
  return <Icon icon="play" {...props} />
}

export function PauseIcon(props: MediaIconProps) {
  return <Icon icon="pause" {...props} />
}

export function VolumeIcon({ muted, ...props }: MediaIconProps & { muted?: boolean }) {
  return <Icon icon="volume" data-muted={muted || undefined} {...props} />
}

export function EnterFullscreenIcon(props: MediaIconProps) {
  return <Icon icon="enterFullscreen" {...props} />
}

export function ExitFullscreenIcon(props: MediaIconProps) {
  return <Icon icon="exitFullscreen" {...props} />
}

export function PictureInPictureIcon(props: MediaIconProps) {
  return <Icon icon="pictureInPicture" {...props} />
}

/** Outlined when off; filled with knocked-out letters when on. */
export function CaptionsIcon({ active, ...props }: MediaIconProps & { active?: boolean }) {
  return <Icon icon="captions" data-active={active || undefined} {...props} />
}

export function SettingsIcon(props: MediaIconProps) {
  return <Icon icon="settings" {...props} />
}

export function RetryIcon(props: MediaIconProps) {
  return <Icon icon="retry" {...props} />
}

export function CheckIcon(props: MediaIconProps) {
  return <Icon icon="check" {...props} />
}

/** Points forward. `direction="back"` mirrors it. */
export function SeekIcon({ direction, style, ...props }: MediaIconProps & { direction: "back" | "forward" }) {
  return <Icon icon="seek" style={{ transform: direction === "back" ? "scaleX(-1)" : undefined, ...style }} {...props} />
}
