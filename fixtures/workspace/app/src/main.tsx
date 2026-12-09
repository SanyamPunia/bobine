import { createCollection } from "@radix-ui/react-collection"
import { createRoot } from "react-dom/client"
import { VideoPlayer } from "bobinejs/react"
import "bobinejs/bobine.css"

/* Radix 1.0 caps this app at React 18. The player must install next to it */
const [Collection] = createCollection<HTMLDivElement>("Players")
const base = import.meta.env.BASE_URL

function App() {
  return (
    <Collection.Provider scope={undefined}>
      <main style={{ maxWidth: "48rem", margin: "2rem auto" }}>
        <div id="video">
          <VideoPlayer src={`${base}clip.webm`} group="app" />
        </div>
      </main>
    </Collection.Provider>
  )
}

createRoot(document.getElementById("root")!).render(<App />)
