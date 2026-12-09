import { act } from "react"
import { createRoot } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import "@/lib/media-element"
import { AudioPlayer } from "@/components/ui/audio-player"
import { VideoPlayer } from "@/components/ui/video-player"

/* React's act() warns without this flag */
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

beforeEach(() => {
  window.matchMedia = vi.fn(() => ({ matches: true }) as MediaQueryList)
})
afterEach(() => document.body.replaceChildren())

/**
 * The parts after the media element, as tag, slot, role, aria label and the
 * bobine classes. The React players and the custom elements share one
 * stylesheet, so they must produce the same structure.
 */
function outline(root: Element): string[] {
  const media = root.querySelector("video, audio")
  const lines: string[] = []
  const walk = (el: Element, depth: number) => {
    /* React leaves out a part the element keeps with `hidden` */
    if (el === media || el.hasAttribute("hidden")) return
    const classes = [...el.classList].filter((name) => name.startsWith("bobine-")).sort().join(".")
    const attrs = ["data-slot", "role", "aria-label", "aria-hidden", "dir"]
      .filter((name) => el.hasAttribute(name))
      .map((name) => `${name}=${el.getAttribute(name)}`)
    if (el.namespaceURI === "http://www.w3.org/2000/svg") {
      lines.push(`${"  ".repeat(depth)}svg`)
      return
    }
    lines.push(`${"  ".repeat(depth)}${el.tagName.toLowerCase()}${classes ? "." + classes : ""} ${attrs.join(" ")}`.trimEnd())
    for (const child of el.children) walk(child, depth + 1)
  }
  for (const child of root.children) walk(child, 0)
  return lines
}

async function renderReact(node: React.ReactNode) {
  const container = document.createElement("div")
  document.body.append(container)
  const root = createRoot(container)
  await act(async () => root.render(node))
  return { el: container.firstElementChild as Element, unmount: () => act(() => root.unmount()) }
}

function renderElement(html: string) {
  const container = document.createElement("div")
  container.innerHTML = html
  document.body.append(container)
  return container.firstElementChild as Element
}

describe("React and custom element parity", () => {
  it("renders the same video structure", async () => {
    const react = await renderReact(<VideoPlayer src="/clip.mp4" />)
    const element = renderElement('<bobine-video><video src="/clip.mp4" controls></video></bobine-video>')
    expect(outline(element)).toEqual(outline(react.el))
    await react.unmount()
  })

  it("renders the same audio structure", async () => {
    const react = await renderReact(<AudioPlayer src="/song.mp3" title="Song" description="Artist" showSpeed />)
    const element = renderElement('<bobine-audio heading="Song" description="Artist" show-speed><audio src="/song.mp3" controls></audio></bobine-audio>')
    expect(outline(element)).toEqual(outline(react.el))
    await react.unmount()
  })
})
