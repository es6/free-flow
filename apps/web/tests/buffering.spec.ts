import { expect, test, type Locator, type Page } from '@playwright/test'
import { playUntilBuffering } from './bufferingFixture'

const currentEnglishCue = (video: Locator) =>
  video.evaluate((player: HTMLVideoElement) => {
    const track = player.textTracks[0]
    if (track?.language !== 'en' || track.mode !== 'showing') {
      return null
    }
    const cue = track.activeCues?.[0] as VTTCue | undefined
    if (cue && cue.startTime <= player.currentTime && player.currentTime < cue.endTime) {
      return cue.text
    }
    return null
  })

const expectPlaybackPast = async (video: Locator, seconds: number) => {
  const position = () => video.evaluate((player: HTMLVideoElement) => player.currentTime)
  await expect.poll(position).toBeGreaterThan(seconds)
}

test('delivery resumes on the same source with the next English cue', async ({ page }) => {
  const { video, stoppedAtSeconds, resumeDelivery } = await playUntilBuffering(page)
  const originalVideo = await video.elementHandle()
  const source = await video.evaluate((player: HTMLVideoElement) => player.currentSrc)
  expect(source).toMatch(/\/backup\.mp4$/)
  expect(stoppedAtSeconds).toBeLessThan(6.5)

  resumeDelivery()
  await expectPlaybackPast(video, stoppedAtSeconds + 0.5)
  const sameVideo = await video.evaluate((current, original) => current === original, originalVideo)
  expect(sameVideo).toBe(true)
  await expect(video).toHaveJSProperty('currentSrc', source)
  await expect.poll(() => currentEnglishCue(video)).toBe('Sunlight narrows to a crescent.')
})

const openDetails = async (page: Page) => {
  await page.getByRole('button', { name: 'Playback details' }).click()
  return page.getByRole('dialog')
}

test('one wait updates both durations and preserves startup time', async ({ page }) => {
  const { video, stoppedAtSeconds, resumeDelivery } = await playUntilBuffering(page)
  const dialog = await openDetails(page)
  const waiting = dialog.getByText('1 wait · active')
  await expect(waiting).toBeVisible()
  await expect(waiting).toHaveAttribute('aria-live', 'polite')
  const startup = dialog.getByText(/\d+ ms to first playing frame/)
  const firstFrame = await startup.innerText()

  resumeDelivery()
  await expectPlaybackPast(video, stoppedAtSeconds + 0.5)
  await expect(dialog.getByText('1 wait', { exact: true })).toBeVisible()
  await expect(startup).toHaveText(firstFrame)

  const durations = dialog.getByText(/^[1-9]\d* ms$/)
  await expect(durations).toHaveCount(2)
  const [total, longest] = await durations.allTextContents()
  expect(total).toBe(longest)
})

test('a seek during playback does not count as buffering', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const dialog = await openDetails(page)
  const noWaits = dialog.getByText('0 waits', { exact: true })
  await expect(noWaits).toBeVisible()

  const video = page.locator('video')
  await video.evaluate((player: HTMLVideoElement) => {
    player.currentTime = 16
  })
  await expectPlaybackPast(video, 16.2)
  await expect(noWaits).toBeVisible()
})

test('pausing during buffering closes the wait before more bytes arrive', async ({ page }) => {
  const { video, stoppedAtSeconds, resumeDelivery } = await playUntilBuffering(page)
  const dialog = await openDetails(page)
  await expect(dialog.getByText('1 wait · active')).toBeVisible()

  await video.evaluate((player: HTMLVideoElement) => player.pause())
  const oneWait = dialog.getByText('1 wait', { exact: true })
  await expect(oneWait).toBeVisible()
  const durations = dialog.getByText(/^\d+ ms$/)
  await expect(durations).toHaveCount(2)
  const beforeResume = await durations.allTextContents()

  resumeDelivery()
  await video.evaluate((player: HTMLVideoElement) => player.play())
  await expectPlaybackPast(video, stoppedAtSeconds + 0.5)
  await expect(durations).toHaveText(beforeResume)
  await expect(oneWait).toBeVisible()
})
