import { expect, type Page } from '@playwright/test'

const holdRemainingBytes = async (page: Page) => {
  const path = '/fixture/backup.mp4'
  const response = await page.request.get(path)
  const movie = await response.body()
  const prefix = movie.subarray(0, Math.floor(movie.length / 5))
  let resumeDelivery!: () => void
  const deliveryResumed = new Promise<void>((resolve) => {
    resumeDelivery = resolve
  })

  await page.route(path, async (route) => {
    if (route.request().headers().range !== 'bytes=0-') {
      await deliveryResumed
      await route.continue()
      return
    }
    await route.fulfill({
      status: 206,
      contentType: 'video/mp4',
      headers: {
        'Accept-Ranges': 'bytes',
        'Content-Range': `bytes 0-${prefix.length - 1}/${movie.length}`,
      },
      body: prefix,
    })
  })
  return resumeDelivery
}

export const playUntilBuffering = async (page: Page) => {
  const resumeDelivery = await holdRemainingBytes(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const video = page.locator('video')

  // Chrome may defer autoplay until it has enough bytes to play through.
  await video.evaluate((player: HTMLVideoElement) => {
    player.playbackRate = 2
    return player.play()
  })

  const readPlayback = () =>
    video.evaluate((player: HTMLVideoElement) => ({
      hasAdvanced: player.currentTime > 0.5,
      hasNextFrame: player.readyState >= player.HAVE_FUTURE_DATA,
      paused: player.paused,
      seeking: player.seeking,
      ended: player.ended,
    }))
  await expect.poll(readPlayback, 'Expected the playing video to run out of frames').toEqual({
    hasAdvanced: true,
    hasNextFrame: false,
    paused: false,
    seeking: false,
    ended: false,
  })

  const stoppedAtSeconds = await video.evaluate((player: HTMLVideoElement) => player.currentTime)
  return { video, stoppedAtSeconds, resumeDelivery }
}
