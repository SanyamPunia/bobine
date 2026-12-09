import { vi } from "vitest"

/** jsdom has no media pipeline, so emulate the parts the store reads. */
export function fakeMedia(duration = 120, tag: "video" | "audio" = "video") {
  const el = document.createElement(tag)
  let paused = true
  let currentTime = 0
  let volume = 1
  let muted = false
  const volumeChange = () => el.dispatchEvent(new Event("volumechange"))
  Object.defineProperties(el, {
    duration: { get: () => duration },
    paused: { get: () => paused },
    currentTime: {
      get: () => currentTime,
      set: (t: number) => {
        currentTime = t
        el.dispatchEvent(new Event("timeupdate"))
      },
    },
    volume: {
      get: () => volume,
      set: (v: number) => {
        volume = v
        volumeChange()
      },
    },
    muted: {
      get: () => muted,
      set: (m: boolean) => {
        muted = m
        volumeChange()
      },
    },
  })
  el.play = vi.fn(async () => {
    paused = false
    el.dispatchEvent(new Event("play"))
  })
  el.pause = vi.fn(() => {
    paused = true
    el.dispatchEvent(new Event("pause"))
  })
  el.load = vi.fn()
  return el
}
