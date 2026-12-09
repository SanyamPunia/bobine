import { formatTime } from "bobinejs"
import { AudioPlayer, VideoPlayer } from "bobinejs/react"

/* a server component: the core import must not pull in React client code */
export default function Page() {
  return (
    <main className="flex flex-col gap-8">
      <p id="core">{formatTime(3725)}</p>
      <div id="video">
        <VideoPlayer src="/clip.webm" group="page" frameClassName="rounded-none" />
      </div>
      <div id="second">
        <VideoPlayer src="/clip.webm" group="page" nativeFallback />
      </div>
      <div id="audio">
        <AudioPlayer src="/tone.webm" title="Tone" description="Fixture" showSpeed />
      </div>
    </main>
  )
}
