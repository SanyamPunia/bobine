import { formatTime, type MediaState, type MediaStore } from "@/lib/media-store"
import { defaultLabels, seekValueText, type MediaLabels } from "@/lib/media-labels"

/**
 * The player's interactions, free of any framework. A controller holds the
 * logic for one part: `attach(el)` gives it its element and returns a
 * cleanup, and `handlers` are native-event handlers keyed by event type.
 *
 * The custom elements wire the handlers with `bind()`. The React parts call
 * them from their own handlers, after the caller's, so a caller's
 * `preventDefault()` still cancels the default action. A handler never reads
 * `event.currentTarget`, because under React that is the app's root node.
 */

export type Cleanup = () => void
type Handler = (event: Event) => void
export type Handlers = Partial<Record<string, Handler>>
type GetLabels = () => MediaLabels

const clamp = (value: number) => Math.min(Math.max(value, 0), 1)
const toggleAttr = (el: Element, name: string, on: boolean) => el.toggleAttribute(name, on)

/** Adds every handler to `el` as a native listener. Returns the removal. */
export function bind(el: EventTarget, handlers: Handlers): Cleanup {
  const entries = Object.entries(handlers).filter((entry): entry is [string, Handler] => Boolean(entry[1]))
  for (const [type, handler] of entries) el.addEventListener(type, handler)
  return () => {
    for (const [type, handler] of entries) el.removeEventListener(type, handler)
  }
}

/* --------------------------------- Upgrade -------------------------------- */

/**
 * Hands the element over from the browser's controls to the player. The page
 * keeps `controls` in its markup, so without JavaScript the native controls
 * still work. The stylesheet hides the player's own UI until
 * `data-bobine-ready` is set.
 */
export function upgrade(root: HTMLElement, media: HTMLMediaElement): Cleanup {
  const hadControls = media.controls
  media.controls = false
  root.setAttribute("data-bobine-ready", "")
  return () => {
    root.removeAttribute("data-bobine-ready")
    if (hadControls) media.controls = true
  }
}

/* ---------------------------------- Root ---------------------------------- */

export type RootOptions = {
  /** Milliseconds of pointer inactivity before controls hide during playback. */
  idleTimeout?: number
  /** Keyboard shortcuts while focus is inside the player. */
  hotkeys?: boolean
  /**
   * Mirror the store into the root's state attributes. The custom elements
   * turn this on. React renders the same attributes itself, so they are in
   * the server HTML.
   */
  writeState?: boolean
}

/* keep the controls awake while a menu is open */
const MENU_OPEN = "[data-slot='media-settings'][data-open]"

/**
 * Hovering the control bar keeps it awake, but only on a device that can
 * hover. On touch, `:hover` sticks to the last tapped control, so the bar would
 * never sleep after a tap.
 */
const holdAwakeSelector = () =>
  window.matchMedia("(hover: hover)").matches ? `[data-slot='media-controls']:hover, ${MENU_OPEN}` : MENU_OPEN

/** The state attributes on the root, as name and present. */
export function stateAttributes(state: MediaState): [string, boolean][] {
  return [
    ["data-paused", state.paused],
    ["data-playing", !state.paused],
    ["data-started", state.started],
    ["data-waiting", state.waiting],
    ["data-fullscreen", state.fullscreen],
    ["data-error", Boolean(state.error)],
    ["data-captions", state.textTrack !== -1 && state.cues.length > 0],
  ]
}

/**
 * The player root: wakes the controls on pointer and keyboard activity,
 * sleeps them while playing, and owns the keyboard shortcuts. It writes
 * `data-active` and `data-idle`, and with `writeState` the other state
 * attributes too.
 */
export function createRootController(store: MediaStore, getOptions: () => RootOptions = () => ({})) {
  let root: HTMLElement | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  let active = false

  const writeIdle = () => {
    if (!root) return
    toggleAttr(root, "data-active", active)
    toggleAttr(root, "data-idle", !active && !store.getState().paused)
  }

  const sync = () => {
    if (!root) return
    if (getOptions().writeState) {
      for (const [name, on] of stateAttributes(store.getState())) toggleAttr(root, name, on)
    }
    writeIdle()
  }

  const sleep = () => {
    clearTimeout(timer)
    active = false
    writeIdle()
  }

  const wake = () => {
    active = true
    writeIdle()
    clearTimeout(timer)
    const idleTimeout = getOptions().idleTimeout ?? 2000
    timer = setTimeout(function rest() {
      if (root?.querySelector(holdAwakeSelector())) {
        timer = setTimeout(rest, idleTimeout)
        return
      }
      sleep()
    }, idleTimeout)
  }

  const keydown = (event: KeyboardEvent) => {
    const { hotkeys = true } = getOptions()
    if (!hotkeys || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
    const target = event.target as HTMLElement
    if (target.closest("input, textarea, select, [contenteditable='true'], [data-slot='media-settings']")) return
    const onButton = target.tagName === "BUTTON"

    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    const keymap: Record<string, () => void> = {
      " ": () => store.toggle(),
      k: () => store.toggle(),
      j: () => store.seekBy(-10),
      l: () => store.seekBy(10),
      ArrowLeft: () => store.seekBy(-5),
      ArrowRight: () => store.seekBy(5),
      ArrowUp: () => store.setVolume(store.getState().volume + 0.1),
      ArrowDown: () => store.setVolume(store.getState().volume - 0.1),
      m: () => store.toggleMute(),
      f: () => store.toggleFullscreen(),
      c: () => store.toggleCaptions(),
      i: () => store.togglePictureInPicture(),
      Home: () => store.seek(0),
      End: () => store.seekToRatio(1),
    }
    for (let digit = 0; digit <= 9; digit++) {
      keymap[String(digit)] = () => store.seekToRatio(digit / 10)
    }
    const action = keymap[key]
    if (!action || (key === " " && onButton)) return
    event.preventDefault()
    action()
    wake()
  }

  const handlers = {
    pointermove: (event: Event) => {
      if ((event as PointerEvent).pointerType === "mouse") wake()
    },
    pointerdown: () => wake(),

    /**
     * A finger lifting fires pointerleave too, so hiding here on touch
     * flashed the controls off after every tap and made the next tap only
     * reveal them. On touch the idle timer hides them instead.
     */
    pointerleave: (event: Event) => {
      if ((event as PointerEvent).pointerType === "mouse") sleep()
    },
    keydown: (event: Event) => keydown(event as KeyboardEvent),
  } satisfies Handlers

  return {
    handlers,
    wake,
    attach(el: HTMLElement): Cleanup {
      root = el
      const unsubscribe = store.subscribe(sync)
      sync()
      return () => {
        clearTimeout(timer)
        unsubscribe()
        root = null
      }
    },
  }
}

/* --------------------------------- Surface -------------------------------- */

export type SurfaceOptions = {
  /** Seconds a double-tap on either half seeks by. 0 disables it. */
  doubleTapSeek?: number
  /** Double-click with a mouse toggles fullscreen. */
  doubleClickFullscreen?: boolean
}

const DOUBLE_TAP_MS = 280

/**
 * The full-bleed click target under the controls. A click toggles playback.
 * On touch, the first tap while playing only reveals the controls, and a
 * double-tap on either half seeks. The "±10s" bubbles are the surface's
 * `[data-seek-indicator]` children, and their text goes in each one's
 * `[data-seek-amount]` element.
 */
export function createSurfaceController(
  store: MediaStore,
  getOptions: () => SurfaceOptions = () => ({}),
  getLabels: GetLabels = () => defaultLabels
) {
  let surface: HTMLElement | null = null
  const pointer = { type: "mouse", revealOnly: false, lastTap: 0 }
  let tapTimer: ReturnType<typeof setTimeout> | undefined
  let flashTimer: ReturnType<typeof setTimeout> | undefined
  let flash: { side: "back" | "forward"; count: number } | null = null

  const seekStep = () => getOptions().doubleTapSeek ?? 10

  const showFlash = (side: "back" | "forward") => {
    if (!surface) return
    flash = { side, count: flash?.side === side ? flash.count + 1 : 1 }
    for (const el of surface.querySelectorAll<HTMLElement>("[data-seek-indicator]")) {
      const shown = el.dataset.seekIndicator === side
      toggleAttr(el, "data-show", shown)
      const amount = el.querySelector("[data-seek-amount]")
      if (shown && amount) amount.textContent = getLabels().seekAmount(flash.count * seekStep())
    }
    clearTimeout(flashTimer)
    flashTimer = setTimeout(() => {
      flash = null
      surface?.querySelectorAll("[data-seek-indicator]").forEach((el) => el.removeAttribute("data-show"))
    }, 650)
  }

  const touchTap = (event: MouseEvent) => {
    const now = performance.now()
    const step = seekStep()
    const { revealOnly, lastTap } = pointer
    if (step > 0 && now - lastTap < DOUBLE_TAP_MS && surface) {
      clearTimeout(tapTimer)
      pointer.lastTap = now
      const rect = surface.getBoundingClientRect()
      const side = event.clientX - rect.left < rect.width / 2 ? "back" : "forward"
      store.seekBy(side === "back" ? -step : step)
      showFlash(side)
      return
    }
    pointer.lastTap = now
    if (revealOnly) return

    /* wait to see whether this tap becomes a double-tap before toggling */
    clearTimeout(tapTimer)
    tapTimer = setTimeout(() => store.toggle(), step > 0 ? DOUBLE_TAP_MS : 0)
  }

  const handlers = {
    pointerdown: (event: Event) => {
      const { pointerType } = event as PointerEvent
      const root = surface?.closest<HTMLElement>("[data-slot='media-root']")
      pointer.type = pointerType

      /* on touch, the first tap while playing reveals controls instead of pausing */
      pointer.revealOnly = pointerType !== "mouse" && !store.getState().paused && !root?.hasAttribute("data-active")
    },
    click: (event: Event) => {
      const click = event as MouseEvent

      /* keyboard activation reports detail 0 and always toggles */
      if (click.detail !== 0 && pointer.type !== "mouse") {
        touchTap(click)
        return
      }
      void store.toggle()
    },
    dblclick: () => {
      if ((getOptions().doubleClickFullscreen ?? true) && pointer.type === "mouse") void store.toggleFullscreen()
    },
  } satisfies Handlers

  return {
    handlers,
    attach(el: HTMLElement): Cleanup {
      surface = el
      return () => {
        clearTimeout(tapTimer)
        clearTimeout(flashTimer)
        surface = null
      }
    },
  }
}

/* --------------------------------- Sliders -------------------------------- */

export type SliderOptions = {
  /** Seek only: seconds per arrow key press. */
  step?: number
  /** Volume only. "vertical" fills from the bottom. */
  orientation?: "horizontal" | "vertical"
}

/**
 * The seek or volume slider. It writes its own `aria-value*` attributes and
 * the fill transform, so playback never re-renders a framework component.
 * The fill is the slider's `[data-fill]` element, the buffered range its
 * `[data-buffer]` element, and the hover time its `[data-preview]` element.
 * The fill is a direct transform write with no transition, so it tracks the
 * finger 1:1.
 */
export function createSliderController(
  store: MediaStore,
  kind: "seek" | "volume",
  getOptions: () => SliderOptions = () => ({}),
  getLabels: GetLabels = () => defaultLabels
) {
  let el: HTMLElement | null = null
  let scrub: { resume: boolean } | null = null
  let dragging = false
  let frame = 0

  const vertical = () => kind === "volume" && getOptions().orientation === "vertical"
  const volumeOf = (s: MediaState) => (s.muted ? 0 : s.volume)

  const paint = (ratio: number) => {
    const fill = el?.querySelector<HTMLElement>("[data-fill]")
    if (fill) fill.style.transform = vertical() ? `scaleY(${ratio})` : `scaleX(${ratio})`
  }

  const writeAria = () => {
    if (!el) return
    const state = store.getState()
    if (kind === "seek") {
      const current = Math.floor(state.currentTime)
      el.setAttribute("aria-valuemax", String(Math.floor(state.duration)))
      el.setAttribute("aria-valuenow", String(current))
      el.setAttribute("aria-valuetext", seekValueText(getLabels(), current, state.duration))
      const buffer = el.querySelector<HTMLElement>("[data-buffer]")
      if (buffer) buffer.style.transform = `scaleX(${state.duration ? clamp(state.bufferedEnd / state.duration) : 0})`
    } else {
      const percent = Math.round(volumeOf(state) * 100)
      el.setAttribute("aria-valuenow", String(percent))
      el.setAttribute("aria-valuetext", getLabels().volumeValue(percent))
      paint(volumeOf(state))
    }
  }

  /* the seek fill follows the media clock every frame while playing */
  const draw = () => {
    cancelAnimationFrame(frame)
    writeAria()
    if (kind !== "seek") return
    const { duration, paused } = store.getState()
    if (!scrub) paint(duration ? clamp((store.getMedia()?.currentTime ?? 0) / duration) : 0)
    if (!paused) frame = requestAnimationFrame(draw)
  }

  const ratioFrom = (event: PointerEvent) => {
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    return clamp(vertical() ? (rect.bottom - event.clientY) / rect.height : (event.clientX - rect.left) / rect.width)
  }

  const setRatio = (ratio: number) => {
    if (kind === "seek") {
      paint(ratio)
      store.seek(ratio * store.getState().duration)
    } else {
      store.setVolume(ratio)
    }
  }

  const preview = (ratio: number | null) => {
    const node = el?.querySelector<HTMLElement>("[data-preview]")
    if (!node) return
    const { duration } = store.getState()
    if (ratio === null || !duration) {
      node.hidden = true
      return
    }
    node.hidden = false
    node.style.left = `${ratio * 100}%`
    node.textContent = formatTime(ratio * duration, duration)
  }

  /**
   * The system can take a touch away mid-drag (an edge swipe, an incoming
   * call). Without the cancel handler the bar stayed in scrub mode: paused,
   * with the fill frozen.
   */
  const endDrag = (event: Event) => {
    const { pointerId } = event as PointerEvent
    if (el?.hasPointerCapture?.(pointerId)) el.releasePointerCapture(pointerId)
    dragging = false
    if (!scrub) return
    const { resume } = scrub
    scrub = null
    if (resume) void store.play()
  }

  const handlers = {
    pointerdown: (event: Event) => {
      const pointer = event as PointerEvent
      if (pointer.button !== 0 || !el) return
      el.setPointerCapture?.(pointer.pointerId)
      if (kind === "seek") {
        scrub = { resume: !store.getState().paused }
        store.pause()
      } else {
        dragging = true
      }
      setRatio(ratioFrom(pointer))
    },
    pointermove: (event: Event) => {
      const pointer = event as PointerEvent
      const ratio = ratioFrom(pointer)
      if (kind === "seek" && pointer.pointerType === "mouse") preview(ratio)
      if (scrub || dragging) setRatio(ratio)
    },
    pointerup: endDrag,
    pointercancel: endDrag,
    pointerleave: () => preview(null),
    keydown: (event: Event) => {
      const key = (event as KeyboardEvent).key
      const state = store.getState()
      let moves: Record<string, number>
      if (kind === "seek") {
        const { currentTime: t, duration: d } = state
        const step = getOptions().step ?? 5
        moves = { ArrowLeft: t - step, ArrowDown: t - step, ArrowRight: t + step, ArrowUp: t + step, PageDown: t - d / 10, PageUp: t + d / 10, Home: 0, End: d }
      } else {
        const v = volumeOf(state)
        moves = { ArrowLeft: v - 0.1, ArrowDown: v - 0.1, ArrowRight: v + 0.1, ArrowUp: v + 0.1, PageDown: v - 0.25, PageUp: v + 0.25, Home: 0, End: 1 }
      }
      if (!(key in moves)) return
      event.preventDefault()
      event.stopPropagation()
      if (kind === "seek") store.seek(moves[key])
      else store.setVolume(moves[key])
    },
  } satisfies Handlers

  return {
    handlers,

    /* re-read the labels, for when they change */
    refresh: writeAria,
    attach(node: HTMLElement): Cleanup {
      el = node
      const unsubscribe = store.subscribe(draw)
      draw()
      preview(null)
      return () => {
        cancelAnimationFrame(frame)
        unsubscribe()
        el = null
      }
    },
  }
}

/* ---------------------------------- Menu ---------------------------------- */

type MenuParts = { root: HTMLElement; trigger: HTMLElement; panel: HTMLElement }

/**
 * The settings popover. `root` holds the trigger and the panel, and the
 * panel's `[data-menu-list]` scrolls. Arrow keys move between
 * `[role=menuitemradio]` items, Escape or a press outside closes it, and
 * choosing an item closes it and returns focus to the trigger.
 */
export function createMenuController() {
  let parts: MenuParts | null = null
  let open = false
  let observer: ResizeObserver | undefined

  const list = () => parts?.panel.querySelector<HTMLElement>("[data-menu-list]") ?? parts?.panel ?? null
  const items = () => Array.from(parts?.panel.querySelectorAll<HTMLElement>("[role='menuitemradio']") ?? [])
  const player = () => parts?.root.closest<HTMLElement>("[data-slot='media-root']") ?? null

  /**
   * A hidden scrollbar gives no sign of more options, so the list's bottom
   * edge fades. The fade is the distance left to scroll, capped at 24px, so it
   * eases out with the scroll. It sits on the inner list, so the panel's edge
   * and background stay whole.
   */
  const edge = () => {
    const el = list()
    if (!el) return
    const left = Math.min(24, el.scrollHeight - el.clientHeight - el.scrollTop)
    el.style.maskImage = left > 1 ? `linear-gradient(to bottom, black calc(100% - ${left}px), rgb(0 0 0 / 0.3))` : ""
  }

  /**
   * The player clips its children, so on a short player (a phone in
   * portrait) a full-height panel lost its top rows. Cap the panel to the
   * space above the trigger and let it scroll.
   */
  const fit = () => {
    const frame = player()
    if (!parts || !frame) return
    const space = parts.trigger.getBoundingClientRect().top - frame.getBoundingClientRect().top - 16
    parts.panel.style.maxHeight = `${Math.max(96, Math.min(288, space))}px`
    edge()
  }

  const onOutside = (event: PointerEvent) => {
    if (!parts?.root.contains(event.target as Node)) setOpen(false)
  }

  function setOpen(next: boolean, returnFocus = false) {
    if (!parts || open === next) return
    const { root, trigger, panel } = parts
    open = next
    toggleAttr(root, "data-open", open)
    trigger.setAttribute("aria-expanded", String(open))
    panel.hidden = !open
    if (open) {
      trigger.setAttribute("aria-controls", panel.id)
      fit()
      observer = new ResizeObserver(fit)
      const frame = player()
      if (frame) observer.observe(frame)
      list()?.addEventListener("scroll", edge, { passive: true })
      document.addEventListener("pointerdown", onOutside)
      items().find((item) => item.getAttribute("aria-checked") === "true")?.focus()
    } else {
      trigger.removeAttribute("aria-controls")
      observer?.disconnect()
      list()?.removeEventListener("scroll", edge)
      document.removeEventListener("pointerdown", onOutside)
      if (returnFocus) trigger.focus()
    }
  }

  const triggerHandlers = {
    click: () => setOpen(!open),
  } satisfies Handlers

  const panelHandlers = {
    click: (event: Event) => {
      if ((event.target as HTMLElement).closest("[role='menuitemradio']")) setOpen(false, true)
    },
    keydown: (event: Event) => {
      const { key } = event as KeyboardEvent
      if (key === "Escape") {
        event.stopPropagation()
        setOpen(false, true)
        return
      }
      const step = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[key]
      if (!step) return
      event.preventDefault()
      event.stopPropagation()
      const all = items()
      const index = all.indexOf(document.activeElement as HTMLElement)
      all[(index + step + all.length) % all.length]?.focus()
    },
  } satisfies Handlers

  return {
    triggerHandlers,
    panelHandlers,
    isOpen: () => open,
    attach(next: MenuParts): Cleanup {
      parts = next
      next.panel.hidden = true
      next.trigger.setAttribute("aria-expanded", "false")
      return () => {
        setOpen(false)
        parts = null
      }
    },
  }
}
