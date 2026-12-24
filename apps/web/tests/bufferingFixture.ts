import { expect, type Page } from '@playwright/test'

const holdRemainingBytes = async (page: Page) => {
  const path = '/fixture/backup.mp4'
  const response = await page.request.get(path)
  const movie = await response.body()
  const prefix = movie.subarray(0, Math.floor(movie.length / 5))
  type Outcome = 'continue' | 'fail'
  let release!: (outcome: Outcome) => void
  const outcome = new Promise<Outcome>((resolve) => {
    release = resolve
  })

  await page.route(path, async (route) => {
    if (route.request().headers().range === 'bytes=0-') {
      return route.fulfill({
        status: 206,
        contentType: 'video/mp4',
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes 0-${prefix.length - 1}/${movie.length}`,
        },
        body: prefix,
      })
    }
    if ((await outcome) === 'fail') {
      return route.fulfill({ status: 404 })
    }
    return route.continue()
  })
  return {
    resumeDelivery: () => release('continue'),
    rejectRemainingBytes: () => release('fail'),
    restoreDelivery: () => page.unroute(path),
  }
}

export const playUntilBuffering = async (page: Page) => {
  const { resumeDelivery, rejectRemainingBytes, restoreDelivery } = await holdRemainingBytes(page)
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
  const failDelivery = async () => {
    const handle = await video.evaluateHandle((player: HTMLVideoElement) => player)
    rejectRemainingBytes()
    const networkFailed = () =>
      handle.evaluate((player) => player.error?.code === MediaError.MEDIA_ERR_NETWORK)
    await expect.poll(networkFailed).toBe(true)
  }
  return { video, stoppedAtSeconds, resumeDelivery, failDelivery, restoreDelivery }
}
