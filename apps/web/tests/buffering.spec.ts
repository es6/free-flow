import { expect, test, type Locator } from '@playwright/test'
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
  const source = await video.evaluate((player: HTMLVideoElement) => player.currentSrc)
  expect(source).toMatch(/\/backup\.mp4$/)
  expect(stoppedAtSeconds).toBeLessThan(6.5)

  resumeDelivery()
  await expectPlaybackPast(video, stoppedAtSeconds + 0.5)
  await expect(video).toHaveJSProperty('currentSrc', source)
  await expect.poll(() => currentEnglishCue(video)).toBe('Sunlight narrows to a crescent.')
})
