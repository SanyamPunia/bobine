import { createMediaStore, formatTime, type MediaState, type MediaStore } from "@/lib/media-store"
import { describeMediaError, labelsFromData, resolveLabels, type MediaLabels } from "@/lib/media-labels"
import { joinGroup } from "@/lib/media-group"
import {
  bind,
  createMenuController,
  createRootController,
  createSliderController,
  createSurfaceController,
  upgrade,
  type Cleanup,
} from "@/lib/media-behaviors"
import { iconMarkup, type IconName } from "@/lib/media-icons"

/**
 * `<bobine-video>` and `<bobine-audio>`: the players for pages without a
 * framework. The page writes the media element itself, with `controls`, so
 * the media works before this script loads and without JavaScript:
 *
 *   <bobine-video group="films">
 *     <video src="/a.mp4" controls playsinline></video>
 *   </bobine-video>
 *
 * The element never moves the page's children. It appends its own parts
 * after them and removes them again when it leaves the page.
 */

type Kind = "video" | "audio"

/* ------------------------------- DOM helpers ------------------------------ */

type Attrs = Record<string, string | boolean | undefined>

function h(tag: string, attrs: Attrs = {}, children: (Node | string)[] = []): HTMLElement {
  const el = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value === undefined) continue
    el.setAttribute(name, value === true ? "" : value)
  }
  el.append(...children)
  return el
}

function icon(name: IconName, extra = ""): Element {
  const holder = document.createElement("span")
  holder.innerHTML = iconMarkup(name, extra)
  return holder.firstElementChild as Element
}

/* sets an attribute only when it changes, so updates stay cheap */
function setAttr(el: Element, name: string, value: string | boolean) {
  if (value === false) {
    if (el.hasAttribute(name)) el.removeAttribute(name)
    return
  }
  const next = value === true ? "" : value
  if (el.getAttribute(name) !== next) el.setAttribute(name, next)
}

function setText(el: Node, text: string) {
  if (el.textContent !== text) el.textContent = text
}

/* -------------------------------- Element --------------------------------- */

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2]
const AUDIO_RATES = [1, 1.5, 2, 0.75]

class BobinePlayer extends HTMLElement {
  static observedAttributes = ["labels", "group"]

  protected kind: Kind = "video"
  #store: MediaStore | null = null
  #media: HTMLMediaElement | null = null
  #cleanups: Cleanup[] = []
  #parts: HTMLElement[] = []
  #labels: MediaLabels = resolveLabels()
  #labelsProperty: Partial<MediaLabels> | null = null
  #leaveGroup: Cleanup | null = null
  #waiting: MutationObserver | null = null
  #update: (() => void) | null = null

  /** Labels with functions, for text a JSON attribute cannot express. */
  get labels(): MediaLabels {
    return this.#labels
  }

  set labels(value: Partial<MediaLabels> | null) {
    this.#labelsProperty = value
    this.#resolveLabels()
  }

  /** The player's store, for custom controls: play, seek, setVolume and more. */
  get store(): MediaStore | null {
    return this.#store
  }

  connectedCallback() {
    if (this.#store) return
    const media = this.querySelector<HTMLMediaElement>(this.kind)

    /* defined before the parser reached the media element: wait for it */
    if (!media) {
      this.#waiting ??= new MutationObserver(() => {
        if (!this.querySelector(this.kind)) return
        this.#waiting?.disconnect()
        this.#waiting = null
        this.connectedCallback()
      })
      this.#waiting.observe(this, { childList: true, subtree: true })
      return
    }
    this.#mount(media)
  }

  disconnectedCallback() {
    this.#waiting?.disconnect()
    this.#waiting = null
    this.#unmount()
  }

  attributeChangedCallback(name: string) {
    if (name === "labels") this.#resolveLabels()
    if (name === "group") this.#joinGroup()
  }

  #flag(name: string, fallback: boolean) {
    const value = this.getAttribute(name)
    if (value === null) return fallback
    return value !== "false"
  }

  #resolveLabels() {
    let fromAttribute: Partial<MediaLabels> = {}
    const raw = this.getAttribute("labels")
    if (raw) {
      try {
        fromAttribute = labelsFromData(JSON.parse(raw))
      } catch {
        console.warn("bobine: the labels attribute is not valid JSON.")
      }
    }
    this.#labels = resolveLabels({ ...fromAttribute, ...this.#labelsProperty })
    this.#update?.()
  }

  #joinGroup() {
    this.#leaveGroup?.()
    this.#leaveGroup = null
    const group = this.getAttribute("group")
    if (group && this.#media) this.#leaveGroup = joinGroup(group, this.#media)
  }

  #unmount() {
    this.#leaveGroup?.()
    this.#leaveGroup = null
    this.#cleanups.reverse().forEach((cleanup) => cleanup())
    this.#cleanups = []
    this.#parts.forEach((part) => part.remove())
    this.#parts = []
    this.#store?.attach(null)
    this.#store?.setContainer(null)
    this.#store = null
    this.#media = null
    this.#update = null
  }

  #mount(media: HTMLMediaElement) {
    const store = createMediaStore({ persistKey: this.getAttribute("persist-key") ?? undefined })
    this.#store = store
    this.#media = media
    this.#resolveLabels()
    const labels = () => this.#labels
    const tooltips = this.#flag("tooltips", true)
    const hotkeys = this.#flag("hotkeys", true)

    this.setAttribute("data-bobine", this.kind)
    this.setAttribute("data-slot", "media-root")
    if (this.kind === "video" && media instanceof HTMLVideoElement) media.playsInline = true
    store.attach(media)
    store.setContainer(this)

    const root = createRootController(store, () => ({
      idleTimeout: Number(this.getAttribute("idle-timeout")) || 2000,
      hotkeys,
      writeState: true,
    }))
    this.#cleanups.push(root.attach(this), bind(this, root.handlers), upgrade(this, media))

    /* ------------------------------ Parts ------------------------------ */

    const updates: ((state: MediaState) => void)[] = []

    const tooltip = (align: string, shortcut?: string) => {
      if (!tooltips) return null
      const text = document.createTextNode("")
      const children: Node[] = [text]
      if (hotkeys && shortcut) children.push(h("kbd", {}, [shortcut]))
      const el = h("span", { class: "bobine-tooltip", "aria-hidden": "true", "data-slot": "media-tooltip", "data-align": align }, children)
      return { el, set: (label: string) => setText(text, label) }
    }

    const button = (className: string, align: string | null, shortcut: string | undefined, content: Node[]) => {
      const tip = align ? tooltip(align, shortcut) : null
      const el = h("button", { type: "button", class: `bobine-button ${className}`, "data-slot": "media-button" }, content)
      if (tip) el.append(tip.el)
      return { el, tip }
    }

    const swap = (a: Element, b: Element) => {
      const first = h("span", { "data-on": true }, [a])
      const second = h("span", {}, [b])
      return { el: h("span", { class: "bobine-swap" }, [first, second]), show: (which: "a" | "b") => {
        setAttr(first, "data-on", which === "a")
        setAttr(second, "data-on", which === "b")
      } }
    }

    const playButton = (className: string) => {
      const icons = swap(icon("play"), icon("pause"))
      const { el, tip } = button(className, "start", "K", [icons.el])
      this.#cleanups.push(bind(el, { click: () => void store.toggle() }))
      updates.push((s) => {
        const label = s.paused ? labels().play : labels().pause
        setAttr(el, "aria-label", label)
        tip?.set(label)
        setAttr(el, "disabled", !s.hasSource)
        icons.show(s.paused ? "a" : "b")
      })
      return el
    }

    const muteButton = () => {
      const svg = icon("volume")

      /* no tooltip: the volume popover opens in the same spot */
      const { el } = button("bobine-mute", null, undefined, [svg])
      this.#cleanups.push(bind(el, { click: () => store.toggleMute() }))
      updates.push((s) => {
        const muted = s.muted || s.volume === 0
        setAttr(el, "aria-label", muted ? labels().unmute : labels().mute)
        setAttr(svg, "data-muted", muted)
      })
      return el
    }

    const slider = (kind: "seek" | "volume") => {
      const track = h("span", { class: "bobine-slider-track" }, kind === "seek" ? [h("span", { "data-buffer": true }), h("span", { "data-fill": true })] : [h("span", { "data-fill": true })])
      const children: Node[] = [track, h("span", { class: "bobine-slider-ring" })]
      if (kind === "seek") children.push(h("span", { class: "bobine-seek-preview", "aria-hidden": "true", "data-preview": true, hidden: true }))
      const el = h(
        "div",
        {
          role: "slider",
          tabindex: "0",
          "aria-valuemin": "0",
          "aria-orientation": kind === "volume" ? "vertical" : undefined,
          "aria-valuemax": kind === "volume" ? "100" : undefined,
          "data-slot": `media-${kind}`,
          class: `bobine-slider bobine-${kind}`,
        },
        children
      )
      const controller = createSliderController(store, kind, () => ({ orientation: "vertical" }), labels)
      this.#cleanups.push(controller.attach(el), bind(el, controller.handlers))
      updates.push(() => {
        setAttr(el, "aria-label", kind === "seek" ? labels().seek : labels().volume)
        controller.refresh()
      })
      return el
    }

    const volumeMenu = (glass: boolean) =>
      h("div", { class: "bobine-volume-menu" }, [
        muteButton(),
        h("div", { class: "bobine-volume-popover" }, [h("div", { class: `bobine-volume-panel${glass ? " bobine-glass" : ""}` }, [slider("volume")])]),
      ])

    const time = (type: "current" | "duration" | "remaining", toggle: boolean) => {
      let picked = type
      const el = h("span", { class: "bobine-time", "data-slot": "media-time", dir: "ltr" })
      const text = document.createTextNode("")
      const tip = toggle ? tooltip("center") : null
      const target = toggle ? h("button", { type: "button", class: "bobine-time-toggle" }, [text]) : el
      if (toggle) {
        if (tip) target.append(tip.el)
        el.append(target)
        this.#cleanups.push(
          bind(target, {
            click: () => {
              const other = type === "remaining" ? "current" : "remaining"
              picked = picked === type ? other : type
              this.#update?.()
            },
          })
        )
      } else {
        el.append(text)
      }
      updates.push((s) => {
        const shown = picked
        const value =
          shown === "duration"
            ? Math.floor(s.duration) || Math.ceil(s.duration)
            : shown === "remaining"
              ? Math.ceil(Math.max(s.duration - s.currentTime, 0))
              : Math.floor(s.currentTime)
        const formatted = formatTime(value, s.duration)
        text.data = shown === "remaining" ? `-${formatted}` : formatted
        if (!toggle) return
        const l = labels()
        const name = { current: l.timeElapsed, duration: l.duration, remaining: l.timeRemaining }[shown]
        const other = type === "remaining" ? "current" : "remaining"
        const next = shown === type ? other : type
        setAttr(target, "aria-label", `${name} ${formatted}`)
        tip?.set({ current: l.showElapsed, duration: l.showDuration, remaining: l.showRemaining }[next])
      })
      return el
    }

    const loading = () => {
      const el = h("span", { class: "bobine-loading", role: "status", "data-slot": "media-loading" })
      updates.push((s) => setAttr(el, "aria-label", s.waiting && !s.paused ? labels().loading : false))
      return el
    }

    const error = () => {
      const message = h("p")
      const retry = h("button", { type: "button", class: "bobine-retry" }, [icon("retry"), document.createTextNode("")])
      const el = h("div", { class: "bobine-error", role: "alert", "data-slot": "media-error", hidden: true }, [message, retry])
      this.#cleanups.push(bind(retry, { click: () => store.retry() }))
      updates.push((s) => {
        setAttr(el, "hidden", !s.error)
        if (s.error) setText(message, describeMediaError(s.error, labels()))
        if (retry.lastChild) setText(retry.lastChild, labels().retry)
      })
      return el
    }

    const parts: HTMLElement[] = []

    if (this.kind === "video") {
      /* surface, with the double-tap bubbles */
      const indicator = (side: "back" | "forward") =>
        h("span", { class: "bobine-seek-indicator bobine-glass", "data-seek-indicator": side }, [icon("seek"), h("span", { "data-seek-amount": true })])
      const surface = h("button", { type: "button", class: "bobine-surface", "data-slot": "media-surface" }, [
        h("span", { class: "bobine-seek-indicators", "aria-hidden": "true" }, [indicator("back"), indicator("forward")]),
      ])
      const surfaceController = createSurfaceController(store, () => ({}), labels)
      this.#cleanups.push(surfaceController.attach(surface), bind(surface, surfaceController.handlers))
      updates.push((s) => setAttr(surface, "aria-label", s.paused ? labels().play : labels().pause))

      /* captions, drawn by the player so they can rise above the bar */
      const captions = h("div", { class: "bobine-captions", "data-slot": "media-captions", hidden: true })
      let shownCues: string[] = []
      updates.push((s) => {
        const cues = s.textTrack === -1 ? [] : s.cues
        setAttr(captions, "hidden", cues.length === 0)
        if (cues.length === shownCues.length && cues.every((cue, i) => cue === shownCues[i])) return
        shownCues = cues
        captions.replaceChildren(...cues.map((cue) => h("span", { dir: "auto" }, [cue])))
      })

      /* captions button */
      const captionsIcon = icon("captions")
      const captionsButton = button("bobine-captions-button", "center", "C", [captionsIcon])
      this.#cleanups.push(bind(captionsButton.el, { click: () => store.toggleCaptions() }))
      updates.push((s) => {
        const on = s.textTrack !== -1
        setAttr(captionsButton.el, "hidden", s.textTracks.length === 0)
        setAttr(captionsButton.el, "aria-label", labels().captions)
        setAttr(captionsButton.el, "aria-pressed", String(on))
        setAttr(captionsIcon, "data-active", on)
        captionsButton.tip?.set(on ? labels().captionsOff : labels().captions)
      })

      /* settings menu */
      const trigger = button("", "center", undefined, [icon("settings", 'class="bobine-settings-icon"')])
      setAttr(trigger.el, "aria-haspopup", "menu")
      const rateButtons = PLAYBACK_RATES.map((rate) => {
        const el = h("button", { type: "button", role: "menuitemradio", class: "bobine-menu-rate" }, [`${rate}×`])
        this.#cleanups.push(bind(el, { click: () => store.setPlaybackRate(rate) }))
        return { rate, el }
      })
      const speedLabel = h("span", { class: "bobine-menu-label" })
      const speedGroup = h("div", { role: "group", class: "bobine-menu-group" }, [speedLabel, h("div", { class: "bobine-menu-grid" }, rateButtons.map((r) => r.el))])
      const trackLabel = h("span", { class: "bobine-menu-label" })
      const trackGroup = h("div", { role: "group", class: "bobine-menu-group", hidden: true }, [trackLabel])
      const panelId = `bobine-menu-${Math.random().toString(36).slice(2, 9)}`
      const panel = h("div", { id: panelId, role: "menu", class: "bobine-menu bobine-glass", hidden: true }, [
        h("div", { class: "bobine-menu-list", "data-menu-list": true }, [speedGroup, trackGroup]),
      ])
      const settings = h("div", { class: "bobine-settings", "data-slot": "media-settings" }, [trigger.el, panel])
      const menu = createMenuController()
      this.#cleanups.push(
        menu.attach({ root: settings, trigger: trigger.el, panel }),
        bind(trigger.el, menu.triggerHandlers),
        bind(panel, menu.panelHandlers)
      )

      let trackItems: HTMLElement[] = []
      let trackKey = ""
      const trackOption = (index: number) => {
        const text = h("span", { dir: "auto" })
        const el = h("button", { type: "button", role: "menuitemradio", class: "bobine-menu-item" }, [text, icon("check")])
        this.#cleanups.push(bind(el, { click: () => store.setTextTrack(index) }))
        return el
      }
      updates.push((s) => {
        const l = labels()
        setAttr(trigger.el, "aria-label", l.settings)
        trigger.tip?.set(l.settings)
        setAttr(panel, "aria-label", l.playbackSettings)
        setText(speedLabel, l.speed)
        setAttr(speedGroup, "aria-label", l.speed)
        for (const { rate, el } of rateButtons) {
          setAttr(el, "aria-checked", String(s.playbackRate === rate))
          setAttr(el, "tabindex", s.playbackRate === rate ? "0" : "-1")
          setAttr(el, "aria-label", rate === 1 ? l.normalSpeed : l.speedOption(rate))
        }

        /* rebuild the track list only when the tracks change */
        const key = JSON.stringify(s.textTracks)
        if (key !== trackKey) {
          trackKey = key
          trackItems.forEach((item) => item.remove())
          trackItems = [-1, ...s.textTracks.map((_, i) => i)].map(trackOption)
          trackGroup.append(...trackItems)
        }
        setAttr(trackGroup, "hidden", s.textTracks.length === 0)
        setText(trackLabel, l.captions)
        setAttr(trackGroup, "aria-label", l.captions)
        trackItems.forEach((item, i) => {
          const index = i - 1
          const checked = s.textTrack === index
          setText(item.firstElementChild as Element, index === -1 ? l.off : s.textTracks[index]?.label || l.track(index))
          setAttr(item, "aria-checked", String(checked))
          setAttr(item, "tabindex", checked ? "0" : "-1")
        })
      })

      /* picture in picture, where the browser has it */
      const pip = button("bobine-pip", "end", "I", [icon("pictureInPicture")])
      const pipSupported = "pictureInPictureEnabled" in document && document.pictureInPictureEnabled
      this.#cleanups.push(bind(pip.el, { click: () => void store.togglePictureInPicture() }))
      updates.push((s) => {
        setAttr(pip.el, "hidden", !pipSupported)
        setAttr(pip.el, "aria-pressed", String(s.pictureInPicture))
        setAttr(pip.el, "aria-label", s.pictureInPicture ? labels().exitPictureInPicture : labels().enterPictureInPicture)
        pip.tip?.set(s.pictureInPicture ? labels().exitPictureInPicture : labels().pictureInPicture)
      })

      /* fullscreen */
      const fullIcons = swap(icon("enterFullscreen"), icon("exitFullscreen"))
      const full = button("bobine-fullscreen", "end", "F", [fullIcons.el])
      this.#cleanups.push(bind(full.el, { click: () => void store.toggleFullscreen() }))
      updates.push((s) => {
        setAttr(full.el, "aria-label", s.fullscreen ? labels().exitFullscreen : labels().enterFullscreen)
        full.tip?.set(s.fullscreen ? labels().exitFullscreen : labels().fullscreen)
        fullIcons.show(s.fullscreen ? "b" : "a")
      })

      parts.push(
        surface,
        h("span", { class: "bobine-big-play", "aria-hidden": "true" }, [icon("play")]),
        h("span", { class: "bobine-center" }, [loading()]),
        captions,
        h("span", { class: "bobine-gradient", "aria-hidden": "true" }),
        h("div", { class: "bobine-controls", "data-slot": "media-controls", dir: "ltr" }, [
          playButton("bobine-play"),
          slider("seek"),
          time("remaining", true),
          volumeMenu(true),
          captionsButton.el,
          settings,
          pip.el,
          full.el,
        ]),
        error()
      )
    } else {
      const heading = this.getAttribute("heading")
      const description = this.getAttribute("description")
      const artwork = this.getAttribute("artwork")
      const hasInfo = Boolean(heading || description)
      setAttr(this, "data-has-info", hasInfo)
      if (heading) store.setMetadata({ title: heading, artist: description ?? undefined, artwork: artwork ? [{ src: artwork }] : undefined })

      const lead = artwork
        ? h("span", { class: "bobine-artwork" }, [h("img", { src: artwork, alt: "", draggable: "false" }), playButton("bobine-play")])
        : playButton("bobine-play bobine-audio-play")

      const end = h("div", { class: "bobine-audio-end" })
      if (this.hasAttribute("show-speed")) {
        const { el, tip } = button("bobine-rate", "center", undefined, [document.createTextNode("")])
        setAttr(el, "dir", "ltr")
        el.style.setProperty("--bobine-rate-width", "calc(5ch + 0.75rem)")
        this.#cleanups.push(
          bind(el, {
            click: () => {
              const index = AUDIO_RATES.indexOf(store.getState().playbackRate)
              store.setPlaybackRate(AUDIO_RATES[(index + 1) % AUDIO_RATES.length])
            },
          })
        )
        updates.push((s) => {
          if (el.firstChild) setText(el.firstChild, `${s.playbackRate}×`)
          setAttr(el, "aria-label", labels().speedValue(s.playbackRate))
          tip?.set(labels().playbackSpeed)
        })
        end.append(el)
      }
      end.append(volumeMenu(false))

      parts.push(h("div", { class: "bobine-audio-lead" }, [h("span", {}, [lead, loading()])]))
      if (hasInfo) {
        const info = h("div", { class: "bobine-audio-info" })
        if (heading) info.append(h("span", { dir: "auto", title: heading, class: "bobine-audio-title" }, [heading]))
        if (description) info.append(h("span", { dir: "auto", title: description, class: "bobine-audio-description" }, [description]))
        parts.push(info)
      }
      parts.push(h("div", { class: "bobine-audio-row", dir: "ltr" }, [time("current", false), slider("seek"), time("duration", true)]), end, error())
    }

    this.append(...parts)
    this.#parts = parts

    const update = () => {
      const state = store.getState()
      updates.forEach((fn) => fn(state))
    }
    this.#update = update
    this.#cleanups.push(store.subscribe(update))
    update()
    this.#joinGroup()
  }
}

class BobineVideo extends BobinePlayer {
  protected kind: Kind = "video"
}

class BobineAudio extends BobinePlayer {
  protected kind: Kind = "audio"
}

/* a page can load this file twice. The second definition would throw */
if (typeof customElements !== "undefined") {
  if (!customElements.get("bobine-video")) customElements.define("bobine-video", BobineVideo)
  if (!customElements.get("bobine-audio")) customElements.define("bobine-audio", BobineAudio)
}

declare global {
  interface HTMLElementTagNameMap {
    "bobine-video": BobineVideo
    "bobine-audio": BobineAudio
  }
}

export { BobineVideo, BobineAudio }
