import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@/lib/media-element"
import { fakeMedia } from "./fake-media"

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList)
  localStorage.clear()
})
afterEach(() => document.body.replaceChildren())

function mount(tag: "bobine-video" | "bobine-audio", attrs: Record<string, string> = {}) {
  const host = document.createElement(tag)
  for (const [name, value] of Object.entries(attrs)) host.setAttribute(name, value)
  const media = fakeMedia(100, tag === "bobine-video" ? "video" : "audio")
  media.controls = true
  host.append(media)
  document.body.append(host)
  return { host, media }
}

describe("<bobine-video>", () => {
  it("upgrades the native controls and appends its parts after the media", () => {
    const { host, media } = mount("bobine-video")
    expect(media.controls).toBe(false)
    expect(host.getAttribute("data-bobine")).toBe("video")
    expect(host.hasAttribute("data-bobine-ready")).toBe(true)
    expect(host.firstElementChild).toBe(media)
    expect(host.querySelector("[data-slot='media-controls']")).not.toBeNull()
    expect(host.querySelector("[data-slot='media-seek']")?.getAttribute("role")).toBe("slider")
  })

  it("restores the page's markup when it leaves the page", () => {
    const { host, media } = mount("bobine-video")
    host.remove()
    expect(media.controls).toBe(true)
    expect(host.children.length).toBe(1)
    expect(host.hasAttribute("data-bobine-ready")).toBe(false)
  })

  it("waits for a media element the parser has not reached yet", async () => {
    const host = document.createElement("bobine-video")
    document.body.append(host)
    expect(host.hasAttribute("data-bobine-ready")).toBe(false)
    host.append(fakeMedia())
    await new Promise((resolve) => setTimeout(resolve))
    expect(host.hasAttribute("data-bobine-ready")).toBe(true)
  })

  it("mirrors the store into state attributes", async () => {
    const { host } = mount("bobine-video")
    expect(host.hasAttribute("data-paused")).toBe(true)
    await host.store?.play()
    expect(host.hasAttribute("data-playing")).toBe(true)
  })

  it("reads labels from the attribute and the property", () => {
    const { host } = mount("bobine-video", { labels: JSON.stringify({ play: "播放", seekValue: "{current} / {duration}" }) })
    const play = host.querySelector(".bobine-play")
    expect(play?.getAttribute("aria-label")).toBe("播放")
    expect(host.querySelector("[data-slot='media-seek']")?.getAttribute("aria-valuetext")).toBe("0:00 / 1:40")

    host.labels = { play: "Lecture" }
    expect(play?.getAttribute("aria-label")).toBe("Lecture")

    host.setAttribute("labels", JSON.stringify({ mute: "静音" }))
    expect(host.querySelector(".bobine-mute")?.getAttribute("aria-label")).toBe("静音")
    expect(play?.getAttribute("aria-label")).toBe("Lecture")
  })

  it("plays one member of a group at a time", async () => {
    const a = mount("bobine-video", { group: "films" })
    const b = mount("bobine-video", { group: "films" })
    await a.media.play()
    await b.media.play()
    expect(a.media.paused).toBe(true)
    expect(b.media.paused).toBe(false)
  })

  it("renders no tooltips with tooltips=false", () => {
    const { host } = mount("bobine-video", { tooltips: "false" })
    expect(host.querySelector("[data-slot='media-tooltip']")).toBeNull()
  })
})

describe("<bobine-audio>", () => {
  it("renders the heading, description and speed button", () => {
    const { host } = mount("bobine-audio", { heading: "Song", description: "Artist", "show-speed": "" })
    expect(host.getAttribute("data-bobine")).toBe("audio")
    expect(host.hasAttribute("data-has-info")).toBe(true)
    expect(host.querySelector(".bobine-audio-title")?.textContent).toBe("Song")
    expect(host.querySelector(".bobine-rate")?.getAttribute("aria-label")).toBe("Playback speed 1x")
  })
})
