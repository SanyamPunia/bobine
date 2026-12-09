import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { createMediaStore } from "@/lib/media-store"
import { defaultLabels, labelsFromData, resolveLabels, seekValueText } from "@/lib/media-labels"
import { joinGroup } from "@/lib/media-group"
import { bind, createRootController, createSliderController, stateAttributes, upgrade } from "@/lib/media-behaviors"
import { fakeMedia } from "./fake-media"

/* jsdom has no matchMedia. The root controller reads it when the timer fires */
beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList)
  localStorage.clear()
})

describe("labels", () => {
  it("lays partial labels over the defaults", () => {
    const labels = resolveLabels({ play: "播放" })
    expect(labels.play).toBe("播放")
    expect(labels.pause).toBe(defaultLabels.pause)
    expect(resolveLabels()).toBe(defaultLabels)
  })

  it("fills templates from data and keeps unknown placeholders as written", () => {
    const labels = resolveLabels(
      labelsFromData({
        seekValue: "{current} / {duration}",
        track: "字幕 {number} ({index})",
        speedOption: "{rate} 倍 {unknown}",
        play: "播放",
      })
    )
    expect(labels.seekValue("0:05", "1:00")).toBe("0:05 / 1:00")
    expect(labels.track(0)).toBe("字幕 1 (0)")
    expect(labels.speedOption(1.5)).toBe("1.5 倍 {unknown}")
    expect(labels.play).toBe("播放")
  })

  it("drops keys that are not labels and values of the wrong type", () => {
    const labels = labelsFromData({ nope: "x", play: 3, pause: "暂停" })
    expect(labels).toEqual({ pause: "暂停" })
  })

  it("writes the seek value text with matching time fields", () => {
    expect(seekValueText(defaultLabels, 5, 3700)).toBe("0:00:05 of 1:01:40")
  })
})

describe("joinGroup", () => {
  it("pauses the other members when one plays", async () => {
    const a = fakeMedia()
    const b = fakeMedia()
    const leaveA = joinGroup("films", a)
    const leaveB = joinGroup("films", b)

    await a.play()
    await b.play()
    expect(a.paused).toBe(true)
    expect(b.paused).toBe(false)

    leaveA()
    leaveB()
  })

  it("leaves other groups alone, and stops after leaving", async () => {
    const a = fakeMedia()
    const b = fakeMedia()
    const leaveA = joinGroup("one", a)
    const leaveB = joinGroup("two", b)
    await a.play()
    await b.play()
    expect(a.paused).toBe(false)

    leaveA()
    leaveB()
    const c = fakeMedia()
    const leaveC = joinGroup("one", c)
    await c.play()
    expect(a.paused).toBe(false)
    leaveC()
  })
})

describe("upgrade", () => {
  it("removes native controls and restores them on cleanup", () => {
    const root = document.createElement("div")
    const media = fakeMedia()
    media.controls = true
    const undo = upgrade(root, media)
    expect(media.controls).toBe(false)
    expect(root.hasAttribute("data-bobine-ready")).toBe(true)

    undo()
    expect(media.controls).toBe(true)
    expect(root.hasAttribute("data-bobine-ready")).toBe(false)
  })
})

describe("root controller", () => {
  afterEach(() => vi.useRealTimers())

  function setup(options = {}) {
    const store = createMediaStore()
    const media = fakeMedia(100)
    store.attach(media)
    const root = document.createElement("div")
    const button = document.createElement("button")
    const input = document.createElement("input")
    root.append(button, input)
    document.body.append(root)
    const controller = createRootController(store, () => options)
    const detach = controller.attach(root)
    const unbind = bind(root, controller.handlers)
    const press = (key: string, target: HTMLElement = root) => {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })
      target.dispatchEvent(event)
      return event
    }
    const cleanup = () => {
      unbind()
      detach()
      root.remove()
    }
    return { store, media, root, button, input, press, cleanup }
  }

  it("maps the keyboard shortcuts", async () => {
    const { store, press, cleanup } = setup()
    press("k")
    await Promise.resolve()
    expect(store.getState().paused).toBe(false)
    press("m")
    expect(store.getState().muted).toBe(true)
    press("5")
    expect(store.getState().currentTime).toBe(50)
    press("ArrowRight")
    expect(store.getState().currentTime).toBe(55)
    press("j")
    expect(store.getState().currentTime).toBe(45)
    press("Home")
    expect(store.getState().currentTime).toBe(0)
    cleanup()
  })

  it("leaves Space on a button and keys in a text field to the browser", () => {
    const { store, button, input, press, cleanup } = setup()
    expect(press(" ", button).defaultPrevented).toBe(false)
    expect(press("m", input).defaultPrevented).toBe(false)
    expect(store.getState().muted).toBe(false)
    cleanup()
  })

  it("does nothing with hotkeys off", () => {
    const { store, press, cleanup } = setup({ hotkeys: false })
    expect(press("m").defaultPrevented).toBe(false)
    expect(store.getState().muted).toBe(false)
    cleanup()
  })

  it("wakes on a pointer and goes idle after the timeout while playing", async () => {
    vi.useFakeTimers()
    const { store, root, cleanup } = setup({ idleTimeout: 1000 })
    await store.play()
    root.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
    expect(root.hasAttribute("data-active")).toBe(true)
    expect(root.hasAttribute("data-idle")).toBe(false)

    vi.advanceTimersByTime(1000)
    expect(root.hasAttribute("data-active")).toBe(false)
    expect(root.hasAttribute("data-idle")).toBe(true)
    cleanup()
  })

  it("writes the state attributes only with writeState", async () => {
    const plain = setup()
    await plain.store.play()
    expect(plain.root.hasAttribute("data-playing")).toBe(false)
    plain.cleanup()

    const mirrored = setup({ writeState: true })
    expect(mirrored.root.hasAttribute("data-paused")).toBe(true)
    await mirrored.store.play()
    expect(mirrored.root.hasAttribute("data-playing")).toBe(true)
    expect(mirrored.root.hasAttribute("data-started")).toBe(true)
    mirrored.cleanup()
  })
})

describe("stateAttributes", () => {
  it("names every state attribute", () => {
    const names = stateAttributes(createMediaStore().getState()).map(([name]) => name)
    expect(names).toEqual(["data-paused", "data-playing", "data-started", "data-waiting", "data-fullscreen", "data-error", "data-captions"])
  })
})

describe("slider controller", () => {
  it("writes aria values for seek in the given labels", () => {
    const store = createMediaStore()
    const media = fakeMedia(90)
    store.attach(media)
    const el = document.createElement("div")
    const labels = resolveLabels(labelsFromData({ seekValue: "{current} / {duration}" }))
    const slider = createSliderController(store, "seek", () => ({}), () => labels)
    const detach = slider.attach(el)

    store.seek(30)
    slider.refresh()
    expect(el.getAttribute("aria-valuemax")).toBe("90")
    expect(el.getAttribute("aria-valuenow")).toBe("30")
    expect(el.getAttribute("aria-valuetext")).toBe("0:30 / 1:30")
    detach()
  })

  it("writes the volume as a percent", () => {
    const store = createMediaStore()
    store.attach(fakeMedia())
    const el = document.createElement("div")
    const slider = createSliderController(store, "volume")
    const detach = slider.attach(el)
    store.setVolume(0.4)
    slider.refresh()
    expect(el.getAttribute("aria-valuenow")).toBe("40")
    expect(el.getAttribute("aria-valuetext")).toBe("40%")
    detach()
  })
})
