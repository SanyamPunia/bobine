import { StrictMode, useRef } from "react"
import { createRoot } from "react-dom/client"
import { AudioPlayer, VideoPlayer } from "bobinejs/react"
import "bobinejs/bobine.css"

function App() {
  /* the ref type is part of the React 18 type check */
  const video = useRef<HTMLVideoElement>(null)
  return (
    <main style={{ maxWidth: "48rem", margin: "2rem auto" }}>
      <div id="video">
        <VideoPlayer ref={video} src="/clip.webm" group="page" />
      </div>
      <div id="second">
        <VideoPlayer src="/clip.webm" group="page" labels={{ play: "Lecture" }} />
      </div>
      <div id="audio">
        <AudioPlayer src="/tone.webm" title="Tone" description="Fixture" showSpeed />
      </div>
    </main>
  )
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
)
