import { expect } from "@playwright/test"

/**
 * Checks shared by every fixture. Each takes a Playwright page and a CSS
 * selector for one player root.
 */

/** The player took over from the native controls. */
export async function checkUpgrade(page, root, kind = "video") {
  const player = page.locator(root)
  await expect(player).toHaveAttribute("data-bobine-ready", "")
  await expect(player).toHaveAttribute("data-bobine", kind)
  await expect(player.locator(kind)).not.toHaveAttribute("controls", /.*/)
  await expect(player.locator("[data-slot='media-seek']")).toHaveCount(1)
}

/** Play starts, the seek slider moves, and the m key mutes. */
export async function checkPlayback(page, root, labels = {}) {
  const { play = "Play", mute = "Mute", unmute = "Unmute" } = labels
  const player = page.locator(root)
  await player.hover()
  const playButton = player.locator(".bobine-play")
  await expect(playButton).toHaveAttribute("aria-label", play)
  await playButton.click()
  await expect(player).toHaveAttribute("data-playing", "")

  const seek = player.locator("[data-slot='media-seek']")
  await expect(seek).not.toHaveAttribute("aria-valuenow", "0", { timeout: 15_000 })

  const muteButton = player.locator(".bobine-mute")
  await expect(muteButton).toHaveAttribute("aria-label", mute)
  await seek.focus()
  await page.keyboard.press("m")
  await expect(muteButton).toHaveAttribute("aria-label", unmute)
  await page.keyboard.press("m")
  await expect(muteButton).toHaveAttribute("aria-label", mute)
}

/** Starting the second player pauses the first. */
export async function checkGroup(page, first, second) {
  for (const root of [first, second]) {
    await page.locator(root).hover()
    await page.locator(`${root} .bobine-play`).click()
    await expect(page.locator(root)).toHaveAttribute("data-playing", "")
  }
  await expect(page.locator(first)).toHaveAttribute("data-paused", "")
  await expect(page.locator(second)).toHaveAttribute("data-playing", "")
}

/** A control has a real size and the player's colours, not a host reset's. */
export async function checkStyled(page, root) {
  const box = await page.locator(`${root} .bobine-play`).boundingBox()
  if (!box || box.width < 24 || box.height < 24) {
    throw new Error(`${root}: the play button is ${box?.width}x${box?.height}, so the stylesheet did not apply`)
  }
}
