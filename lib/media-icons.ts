/**
 * The player's icons as SVG markup, so the React parts and the custom
 * elements draw the same shapes. State lives in attributes on the `<svg>`:
 * `data-muted` on the volume icon and `data-active` on the captions icon.
 * The stylesheet fades between the shapes.
 */

export type IconName =
  | "play"
  | "pause"
  | "volume"
  | "enterFullscreen"
  | "exitFullscreen"
  | "pictureInPicture"
  | "captions"
  | "settings"
  | "retry"
  | "check"
  | "seek"

type IconDef = {
  /** Filled shapes draw with fill; the rest are 2px strokes. */
  solid?: boolean
  strokeWidth?: number

  /** Inner markup. `id` is a unique token for ids inside the icon. */
  body: (id: string) => string
}

const captionLetters = "M10.5 10.2a2.2 2.2 0 1 0 0 3.6M17 10.2a2.2 2.2 0 1 0 0 3.6"

export const iconDefs: Record<IconName, IconDef> = {
  /**
   * Optically centred: the filled area's centroid, not the bounding box,
   * sits on the viewBox centre (x = 12). A box-centred triangle looks
   * shifted right, because its weight is in the flat left side.
   */
  play: {
    solid: true,
    body: () => '<path d="M6.87 4.9v14.2a1.5 1.5 0 0 0 2.31 1.26l11.07-7.1a1.5 1.5 0 0 0 0-2.52L9.18 3.64A1.5 1.5 0 0 0 6.87 4.9Z"/>',
  },
  pause: {
    solid: true,
    body: () => '<rect x="5" y="3.5" width="5" height="17" rx="1.6"/><rect x="14" y="3.5" width="5" height="17" rx="1.6"/>',
  },
  volume: {
    body: () =>
      '<path d="M11 5.1v13.8a1 1 0 0 1-1.63.77L5.5 16.5h-2A1.5 1.5 0 0 1 2 15V9a1.5 1.5 0 0 1 1.5-1.5h2l3.87-3.17A1 1 0 0 1 11 5.1Z" fill="currentColor" stroke="none"/>' +
      '<g class="bobine-icon-fade bobine-volume-waves"><path d="M15 9.5a3.5 3.5 0 0 1 0 5"/><path d="M17.8 6.7a7.5 7.5 0 0 1 0 10.6"/></g>' +
      '<g class="bobine-icon-fade bobine-volume-x"><path d="m16 9.5 5 5"/><path d="m21 9.5-5 5"/></g>',
  },
  enterFullscreen: {
    body: () => '<path d="M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3"/>',
  },
  exitFullscreen: {
    body: () => '<path d="M9 4v3a2 2 0 0 1-2 2H4M20 9h-3a2 2 0 0 1-2-2V4M15 20v-3a2 2 0 0 1 2-2h3M4 15h3a2 2 0 0 1 2 2v3"/>',
  },
  pictureInPicture: {
    body: () => '<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><rect x="12" y="11.5" width="6.5" height="5" rx="1" fill="currentColor" stroke="none"/>',
  },

  /* outlined when off, filled with knocked-out letters when on */
  captions: {
    body: (id) =>
      `<mask id="${id}"><rect width="24" height="24" fill="white"/><path d="${captionLetters}" stroke="black"/></mask>` +
      `<rect class="bobine-captions-fill" x="2.5" y="4.5" width="19" height="15" rx="3" fill="currentColor" mask="url(#${id})"/>` +
      '<rect x="2.5" y="4.5" width="19" height="15" rx="3"/>' +
      `<path class="bobine-captions-letters" d="${captionLetters}"/>`,
  },
  settings: {
    body: () => '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  },
  retry: {
    body: () => '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4v4.5H8"/>',
  },
  check: {
    strokeWidth: 2.25,
    body: () => '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  },

  /* points forward. The stylesheet mirrors it for the back bubble */
  seek: {
    solid: true,
    body: () =>
      '<path d="M3 6.7v10.6a1 1 0 0 0 1.55.83L12 13.2v4.1a1 1 0 0 0 1.55.83l7.9-5.3a1 1 0 0 0 0-1.66l-7.9-5.3A1 1 0 0 0 12 6.7v4.1L4.55 5.87A1 1 0 0 0 3 6.7Z"/>',
  },
}

/** The `<svg>` attributes for an icon, as name and value. */
export function iconAttributes(name: IconName): Record<string, string> {
  const def = iconDefs[name]
  const base: Record<string, string> = {
    xmlns: "http://www.w3.org/2000/svg",
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    "aria-hidden": "true",
  }
  if (def.solid) return { ...base, fill: "currentColor" }
  return {
    ...base,
    fill: "none",
    stroke: "currentColor",
    "stroke-width": String(def.strokeWidth ?? 2),
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  }
}

let counter = 0

/** A whole icon as an HTML string, for the custom elements. */
export function iconMarkup(name: IconName, extra = ""): string {
  const attrs = Object.entries(iconAttributes(name))
    .map(([key, value]) => `${key}="${value}"`)
    .join(" ")
  return `<svg ${attrs}${extra ? ` ${extra}` : ""}>${iconDefs[name].body(`bobine-icon-${++counter}`)}</svg>`
}
