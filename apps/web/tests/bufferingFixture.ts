import { expect, type Page } from '@playwright/test'

type Retry = 'healthy retry' | 'held retry' | 'partial retry' | 'persistent failure'
type Outcome = 'continue' | 'fail'

const holdRemainingBytes = async (page: Page) => {
  const path = '/fixture/backup.mp4'
  const response = await page.request.get(path)
  const movie = await response.body()

  let releaseRetry!: () => void
  const held = new Promise<void>((resolve) => {
    releaseRetry = resolve
  })
  let release!: (outcome: Outcome) => void
  const gate = () =>
    new Promise<Outcome>((resolve) => {
      release = resolve
    })

  let outcome = gate()
  let selections = 0
  const setupPaths = ['/api/playback/umbra', '/fixture/primary.mp4', '/umbra.en.vtt']
  page.on('request', (request) => {
    if (setupPaths.includes(new URL(request.url()).pathname)) {
      selections++
    }
  })
  let mediaLoads = 0
  let retry: Retry = 'persistent failure'
  await page.route(path, async (route) => {
    const initialRange = route.request().headers().range === 'bytes=0-'
    if (initialRange) {
      mediaLoads++
      if (mediaLoads > 1) {
        outcome = gate()
      }
    }
    if (mediaLoads > 1 && retry !== 'partial retry') {
      if (retry === 'held retry') {
        await held
        return route.continue()
      }
      return retry === 'healthy retry' ? route.continue() : route.fulfill({ status: 404 })
    }
    if (initialRange) {
      const prefix = movie.subarray(0, Math.floor((movie.length * mediaLoads) / 5))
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
    releaseRetry,
    resumeDelivery: () => release('continue'),
    mediaLoads: () => mediaLoads,
    selections: () => selections,
    rejectRemainingBytes: (next: Retry) => {
      retry = next
      release('fail')
    },
    restoreDelivery: () => page.unroute(path),
  }
}

export const playUntilBuffering = async (page: Page) => {
  const { rejectRemainingBytes, ...delivery } = await holdRemainingBytes(page)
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
  const stalled = {
    hasAdvanced: true,
    hasNextFrame: false,
    paused: false,
    seeking: false,
    ended: false,
  }
  const waitForStall = () => expect.poll(readPlayback).toEqual(stalled)
  await waitForStall()
  const stoppedAtSeconds = await video.evaluate((player: HTMLVideoElement) => player.currentTime)
  const failDelivery = async (result: Retry = 'persistent failure') => {
    const failure = await video.evaluateHandle((player: HTMLVideoElement) => ({
      code: new Promise((resolve) => {
        const capture = (event: Event) => {
          if (event.target === player) {
            window.removeEventListener('error', capture, true)
            resolve(player.error?.code)
          }
        }
        window.addEventListener('error', capture, true)
      }),
    }))
    rejectRemainingBytes(result)
    expect(await failure.evaluate((event) => event.code)).toBe(2)
  }
  return { video, waitForStall, stoppedAtSeconds, failDelivery, ...delivery }
}

export const actDuringRecovery = async (page: Page, action: 'pause' | 'seek') => {
  await page.locator('video').evaluate((video: HTMLVideoElement, action) => {
    video.currentTime = 13
    const intervene = () => {
      if (action === 'pause') {
        video.pause()
      } else {
        video.currentTime = 2
      }
    }
    const onMetadata = () => video.addEventListener('seeking', intervene, { once: true })
    video.addEventListener('loadedmetadata', onMetadata, { once: true })
  }, action)
}
