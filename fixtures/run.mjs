/**
 * Installs the packed bobinejs tarball into real host setups and checks each
 * one in Chromium. For each fixture: copy it to a temp folder, `npm install`
 * the tarball, delete node_modules, `npm ci`, build, serve, and run the smoke
 * checks.
 *
 *   pnpm fixtures              every fixture
 *   pnpm fixtures static-html  one fixture
 *
 * Needs ffmpeg for the test clips. Playwright's Chromium has no H.264, so
 * the clips are WebM.
 */
import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium, expect } from "@playwright/test"
import { serve } from "./serve.mjs"
import { checkGroup, checkPlayback, checkStyled, checkUpgrade } from "./smoke.mjs"

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, "..")
const work = fs.mkdtempSync(path.join(os.tmpdir(), "bobine-fixtures-"))

const run = (command, args, cwd) => {
  console.log(`  $ ${command} ${args.join(" ")}`)
  execFileSync(command, args, { cwd, stdio: ["ignore", "inherit", "inherit"] })
}

/* ------------------------------ Shared setup ------------------------------ */

function pack() {
  const dir = path.join(repo, "packages/bobine")
  run("pnpm", ["build"], dir)
  const out = execFileSync("npm", ["pack", "--json", "--pack-destination", work], { cwd: dir, encoding: "utf8" })
  return path.join(work, JSON.parse(out)[0].filename)
}

function clips() {
  const dir = path.join(work, "clips")
  fs.mkdirSync(dir)
  const ffmpeg = (args) => run("ffmpeg", ["-loglevel", "error", "-y", ...args], dir)
  ffmpeg(["-f", "lavfi", "-i", "testsrc=size=640x360:rate=24:duration=8", "-f", "lavfi", "-i", "sine=frequency=440:duration=8", "-c:v", "libvpx", "-b:v", "300k", "-c:a", "libopus", "-shortest", "clip.webm"])
  ffmpeg(["-f", "lavfi", "-i", "sine=frequency=330:duration=8", "-c:a", "libopus", "tone.webm"])
  return dir
}

function copyClips(from, to) {
  fs.mkdirSync(to, { recursive: true })
  for (const name of ["clip.webm", "tone.webm"]) fs.copyFileSync(path.join(from, name), path.join(to, name))
}

/** Installs the tarball, then proves the lockfile with a clean `npm ci`. */
function install(dir, tarball, workspaces = []) {
  const flags = workspaces.flatMap((name) => ["-w", name])
  run("npm", ["install", "--no-audit", "--no-fund", tarball, ...flags], dir)
  fs.rmSync(path.join(dir, "node_modules"), { recursive: true, force: true })
  run("npm", ["ci", "--no-audit", "--no-fund"], dir)
}

function waitForUrl(url, timeout = 60_000) {
  const start = Date.now()
  return new Promise((resolve, reject) => {
    const attempt = () =>
      fetch(url)
        .then((res) => (res.ok ? resolve() : retry()))
        .catch(retry)
    const retry = () => (Date.now() - start > timeout ? reject(new Error(`${url} did not start`)) : setTimeout(attempt, 500))
    attempt()
  })
}

/* -------------------------------- Fixtures -------------------------------- */

const fixtures = {
  "static-html": {
    media: ".",
    async setup(dir, tarball) {
      install(dir, tarball)
      if (fs.existsSync(path.join(dir, "node_modules/react"))) {
        throw new Error("static-html: npm installed react, so a peer is not optional")
      }
      return serve(dir, 4301)
    },
    async check(browser) {
      const page = await browser.newPage()
      await page.goto("http://localhost:4301/")
      await checkUpgrade(page, "#video")
      await checkUpgrade(page, "#audio", "audio")
      await checkStyled(page, "#video")
      await checkPlayback(page, "#video")
      await checkGroup(page, "#video", "#second")
      await page.close()
      await checkFilms(browser)
      await checkNoScript(browser)
    },
  },

  "react18-vite": {
    media: "public",
    async setup(dir, tarball) {
      install(dir, tarball)
      run("npm", ["run", "build"], dir)
      return serve(path.join(dir, "dist"), 4302)
    },
    async check(browser) {
      const page = await browser.newPage()
      await page.goto("http://localhost:4302/")
      await checkUpgrade(page, "#video [data-bobine]")
      await checkUpgrade(page, "#audio [data-bobine]", "audio")
      await checkStyled(page, "#video [data-bobine]")
      await checkPlayback(page, "#video [data-bobine]")
      await page.locator("#second [data-bobine]").hover()
      await expect(page.locator("#second .bobine-play")).toHaveAttribute("aria-label", "Lecture")
      await checkGroup(page, "#video [data-bobine]", "#second [data-bobine]")
      await page.close()
    },
  },

  "react19-next": {
    media: "public",
    async setup(dir, tarball) {
      install(dir, tarball)
      run("npm", ["run", "build"], dir)
      const server = spawn(path.join(dir, "node_modules/.bin/next"), ["start", "-p", "4303"], { cwd: dir, stdio: "inherit" })
      await waitForUrl("http://localhost:4303/")
      return { close: () => server.kill() }
    },
    async check(browser) {
      const html = await (await fetch("http://localhost:4303/")).text()
      if (!html.includes("1:02:05")) throw new Error("react19-next: the server component did not render the core")
      if (!/<video[^>]*controls/.test(html)) throw new Error("react19-next: nativeFallback did not keep controls in the server HTML")

      const page = await browser.newPage()
      await page.goto("http://localhost:4303/")
      await checkUpgrade(page, "#video [data-bobine]")
      await checkUpgrade(page, "#second [data-bobine]")
      await checkStyled(page, "#video [data-bobine]")

      /* preflight sits under the player, and utilities in className win */
      const radius = await page.locator("#video [data-bobine]").evaluate((el) => getComputedStyle(el).borderTopLeftRadius)
      if (radius !== "0px") throw new Error(`react19-next: rounded-none lost to the player CSS (${radius})`)

      await checkPlayback(page, "#video [data-bobine]")
      await checkGroup(page, "#video [data-bobine]", "#second [data-bobine]")
      await page.close()
    },
  },

  workspace: {
    media: ["site", "app/public"],
    async setup(dir, tarball) {
      install(dir, tarball, ["site", "app"])
      run("npm", ["run", "build", "--workspace", "app"], dir)
      return serve(dir, 4304)
    },
    async check(browser) {
      const page = await browser.newPage()
      await page.goto("http://localhost:4304/site/")
      await checkUpgrade(page, "#video")
      await checkPlayback(page, "#video")
      await page.goto("http://localhost:4304/app/dist/")
      await checkUpgrade(page, "#video [data-bobine]")
      await checkPlayback(page, "#video [data-bobine]")
      await page.close()
    },
  },
}

/* ------------------------- Acceptance: drawcast ------------------------- */

/* the drawcast.me films page: Chinese labels, host tokens, one at a time */
async function checkFilms(browser) {
  const context = await browser.newContext({ reducedMotion: "reduce" })
  const page = await context.newPage()
  await page.goto("http://localhost:4301/films.html")
  const film = page.locator("#film-1")
  await checkUpgrade(page, "#film-1")
  await checkUpgrade(page, "#film-2")

  /* localized labels, including the seek slider's value text */
  await checkPlayback(page, "#film-1", { play: "播放", mute: "静音", unmute: "取消静音" })
  await expect(film.locator("[data-slot='media-seek']")).toHaveAttribute("aria-valuetext", /^\d+:\d\d，共 0:08$/)
  await expect(film.locator(".bobine-fullscreen")).toHaveAttribute("aria-label", "全屏")

  /* the host's gold reaches the seek fill */
  const fill = await film.locator("[data-slot='media-seek'] [data-fill]").evaluate((el) => getComputedStyle(el).backgroundColor)
  const gold = await page.evaluate(() => {
    const probe = document.createElement("span")
    probe.style.color = "var(--gold)"
    document.body.append(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  })
  if (fill !== gold) throw new Error(`films: the seek fill is ${fill}, not the host's gold ${gold}`)

  /* reduced motion turns transitions off */
  const duration = await film.locator(".bobine-controls").evaluate((el) => getComputedStyle(el).transitionDuration)
  if (!duration.split(",").every((value) => parseFloat(value) === 0)) throw new Error(`films: reduced motion kept transitions (${duration})`)

  /* the controls hide while playing and come back on a pointer move. The
     pointer leaves the bar first, because hovering the bar keeps it awake */
  await page.keyboard.press("Home")
  await film.hover({ position: { x: 40, y: 40 } })
  await expect(film).toHaveAttribute("data-idle", "", { timeout: 5000 })
  await film.hover({ position: { x: 60, y: 60 } })
  await expect(film).toHaveAttribute("data-active", "")

  /* full screen goes on the wrapper, so the controls come along */
  await film.locator(".bobine-fullscreen").click()
  await expect(film).toHaveAttribute("data-fullscreen", "")
  const isWrapper = await page.evaluate(() => document.fullscreenElement?.id === "film-1")
  if (!isWrapper) throw new Error("films: full screen is not on the player wrapper")
  await expect(film.locator(".bobine-fullscreen")).toHaveAttribute("aria-label", "退出全屏")
  await page.keyboard.press("f")
  await expect(film).not.toHaveAttribute("data-fullscreen", "")

  /* one film at a time */
  await checkGroup(page, "#film-1", "#film-2")
  await context.close()
}

/** Without JavaScript the page keeps the browser's own controls. */
async function checkNoScript(browser) {
  const context = await browser.newContext({ javaScriptEnabled: false })
  const page = await context.newPage()
  await page.goto("http://localhost:4301/films.html")
  await expect(page.locator("#film-1 video")).toHaveAttribute("controls", "")
  await expect(page.locator("#film-1")).not.toHaveAttribute("data-bobine-ready", /.*/)
  await context.close()
}

/* ---------------------------------- Main ---------------------------------- */

const selected = process.argv.slice(2)
const names = selected.length ? selected : Object.keys(fixtures)
const tarball = pack()
const clipDir = clips()
const browser = await chromium.launch()
const failures = []

for (const name of names) {
  const fixture = fixtures[name]
  if (!fixture) throw new Error(`No fixture named ${name}`)
  console.log(`\n${name}`)
  const dir = path.join(work, name)
  fs.cpSync(path.join(here, name), dir, { recursive: true })
  for (const media of [fixture.media].flat()) copyClips(clipDir, path.join(dir, media))
  let server
  try {
    server = await fixture.setup(dir, tarball)
    await fixture.check(browser)
    console.log(`  ok ${name}`)
  } catch (error) {
    console.error(`  failed ${name}:`, error.message)
    failures.push(name)
  } finally {
    server?.close()
  }
}

await browser.close()
fs.rmSync(work, { recursive: true, force: true })
if (failures.length) {
  console.error(`\nFailed: ${failures.join(", ")}`)
  process.exit(1)
}
console.log("\nAll fixtures passed.")
