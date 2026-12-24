import { test, expect, type Page } from '@playwright/test'

async function expectPlaying(page: Page, after = 0) {
  await expect
    .poll(() =>
      page
        .locator('video')
        .evaluate((video: HTMLVideoElement) => (video.paused ? 0 : video.currentTime)),
    )
    .toBeGreaterThan(after)
}

async function expectCue(page: Page, time: number, text: string) {
  const player = page.locator('video')
  await player.evaluate((video: HTMLVideoElement, target) => {
    video.currentTime = target
  }, time)
  await expect
    .poll(() =>
      player.evaluate((video: HTMLVideoElement) => {
        const track = video.textTracks[0]
        if (track?.mode !== 'showing' || track.language !== 'en') {
          return null
        }
        return (track.activeCues?.[0] as VTTCue | undefined)?.text
      }),
    )
    .toBe(text)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
})

test('mobile details controls support keyboard navigation and touch', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('heading', { level: 1, name: 'Umbra' })).toBeVisible()
  const details = page.getByRole('button', { name: 'Playback details' })
  await expect(details).toBeVisible()
  expect(await details.boundingBox()).toMatchObject({ width: 44, height: 44 })
  await details.press('Enter')

  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { level: 2, name: 'Playback details' })).toBeVisible()
  const close = dialog.getByRole('button', { name: 'Close details' })
  await expect(close).toBeFocused()
  const target = await close.boundingBox()
  expect(target?.width).toBeGreaterThanOrEqual(44)
  expect(target?.height).toBeGreaterThanOrEqual(44)

  await page.keyboard.press('Enter')
  await expect(dialog).toBeHidden()
  await expect(details).toBeFocused()
})

test('a bogus 200 response falls back to playable video with timed English captions', async ({
  page,
}) => {
  const primary = page.waitForResponse('**/fixture/primary.mp4')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  expect((await primary).status()).toBe(200)
  await expectPlaying(page)
  const player = page.locator('video')
  expect(await player.evaluate((video: HTMLVideoElement) => video.currentSrc)).toMatch(
    /\/backup\.mp4$/,
  )

  const details = page.getByRole('button', { name: 'Playback details' })
  const dialog = page.getByRole('dialog')
  await details.click()
  await expect(dialog).toContainText('Backup selected')
  await expect(dialog).toContainText(/\d+ ms to first playing frame/)
  await page.keyboard.press('Escape')

  // Pause before seeking so the timing assertions don't depend on CI speed.
  await player.evaluate((video: HTMLVideoElement) => video.pause())
  await expectCue(page, 12, 'Totality.')
  await expectCue(page, 8, 'Sunlight narrows to a crescent.')
  await expect(player).toHaveJSProperty('paused', true)
  await player.evaluate((video: HTMLVideoElement) => video.play())
  await expectPlaying(page, 8.2)
  await details.click()
  await expect(dialog.getByText('0 waits', { exact: true })).toBeVisible()
})

test('a chapter can be resumed after reload and completion clears the bookmark', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Play The return' }).click()
  await expectPlaying(page, 18)
  await page.locator('video').evaluate((video: HTMLVideoElement) => video.pause())
  await page.reload()
  await page.getByRole('button', { name: /^Resume/ }).click()
  await expectPlaying(page, 18)
  await page.locator('video').evaluate((video: HTMLVideoElement) => {
    video.currentTime = video.duration - 0.3
  })
  await expect
    .poll(() => page.locator('video').evaluate((video: HTMLVideoElement) => video.ended))
    .toBe(true)
  await page.getByRole('button', { name: 'Umbra' }).click()
  await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
})

test('retry starts at the requested chapter after both sources fail', async ({ page }) => {
  const details = page.getByRole('button', { name: 'Playback details' })
  const dialog = page.getByRole('dialog')
  await page.route('**/fixture/backup.mp4', (route) => route.fulfill({ status: 503 }))
  await page.getByRole('button', { name: 'Play Totality' }).click()
  await expect(page.getByRole('alert')).toContainText('Neither source could play')
  await details.click()
  await expect(dialog).toContainText('Both sources failed')
  await expect(dialog).toContainText('No playable source')
  await page.keyboard.press('Escape')
  await page.unroute('**/fixture/backup.mp4')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expectPlaying(page, 12)
  await details.click()
  await expect(dialog).toContainText('Backup selected')
  await expect(dialog).toContainText(/\d+ ms to first playing frame/)
})

test('an invalid playback plan can be retried against the real API', async ({ page }) => {
  await page.route(
    '**/api/playback/umbra',
    (route) =>
      route.fulfill({
        json: {
          primary: 'https://example.invalid/wrong.mp4',
          backup: '/fixture/backup.mp4',
          englishCaptions: '/umbra.en.vtt',
        },
      }),
    { times: 1 },
  )
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const alert = page.getByRole('alert')
  await expect(alert.getByRole('heading', { level: 2 })).toContainText(
    'Could not load playback options',
  )
  await expect(page.locator('video')).toHaveCount(0)
  await page.getByRole('button', { name: 'Try again' }).click()
  await expectPlaying(page)
})

test('a missing caption file is reported while the video continues', async ({ page }) => {
  await page.route('**/umbra.en.vtt', (route) => route.fulfill({ status: 404 }))
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('English captions could not load')
  await expectPlaying(page)
})

test('keyboard users can opt out of captions and return to Play', async ({ page }) => {
  await page.getByRole('button', { name: 'English' }).press('Space')
  await page.getByRole('button', { name: 'Play Totality' }).press('Enter')
  await expectPlaying(page, 12)
  const mode = await page
    .locator('video')
    .evaluate((video: HTMLVideoElement) => video.textTracks[0]?.mode)
  expect(mode).toBe('disabled')
  await page.getByRole('button', { name: 'Umbra' }).press('Enter')
  await expect(page.getByRole('button', { name: /^Resume/ })).toBeFocused()
})

test('Back cancels the pending lookup and restores focus before the next chapter', async ({
  page,
}) => {
  const lookup = '**/api/playback/umbra'
  // Leave only the first request unanswered. The next one reaches the real API.
  await page.route(lookup, () => {}, { times: 1 })
  const play = page.getByRole('button', { name: 'Play', exact: true })
  const details = page.getByRole('button', { name: 'Playback details' })
  const dialog = page.getByRole('dialog')

  const pending = page.waitForRequest(lookup)
  await play.click()
  const first = await pending
  // Require cancellation before the eight-second lookup deadline.
  const cancelled = page.waitForEvent('requestfailed', {
    predicate: (request) => request === first,
    timeout: 4000,
  })
  await page.getByRole('button', { name: 'Umbra' }).click()
  await cancelled
  await expect(play).toBeFocused()
  await details.click()
  await expect(dialog).toContainText('Waiting for playback')
  await expect(dialog).not.toContainText('Startup')
  await page.keyboard.press('Escape')

  await page.getByRole('button', { name: 'Play Totality' }).click()
  await expectPlaying(page, 12)
  const player = page.locator('video')
  await details.click()
  await expect(dialog).toContainText('Backup selected')
  await page.keyboard.press('Escape')
  await player.evaluate((video: HTMLVideoElement) => video.pause())
  await expectCue(page, 12, 'Totality.')
})

async function withholdFrames(page: Page) {
  await page.evaluate(() => {
    HTMLVideoElement.prototype.requestVideoFrameCallback = () => 1
  })
}

test('startup includes the time spent waiting for the playback plan', async ({ page }) => {
  const lookupMs = 500
  await page.route('**/api/playback/umbra', async (route) => {
    const releaseAt = await page.evaluate((delay) => performance.now() + delay, lookupMs)
    await page.waitForFunction((time) => performance.now() >= time, releaseAt)
    await route.continue()
  })

  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.getByRole('button', { name: 'Playback details' }).click()
  const timing = page.getByRole('dialog').getByText(/\d+ ms to first playing frame/)
  await expect(timing).toBeVisible()
  expect(Number.parseInt(await timing.innerText(), 10)).toBeGreaterThanOrEqual(lookupMs)
})

test('selection without frame callbacks leaves startup pending', async ({ page }) => {
  await withholdFrames(page)
  await page.getByRole('button', { name: 'Play Totality' }).click()
  await expectPlaying(page, 12)
  await page.getByRole('button', { name: 'Playback details' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toContainText('Backup selected')
  await expect(dialog).toContainText('Waiting for playback to advance')
})

test('playback continues without the frame API', async ({ page }) => {
  await page.evaluate(() => {
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback')
  })
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expectPlaying(page)
  await page.getByRole('button', { name: 'Playback details' }).click()
  await expect(page.getByRole('dialog')).toContainText('Measurement unavailable')
})

test('a tab visibility change invalidates timing without cancelling playback', async ({ page }) => {
  await withholdFrames(page)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expectPlaying(page)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await page.getByRole('button', { name: 'Playback details' }).click()
  await expect(page.getByRole('dialog')).toContainText('Measurement unavailable')
  await expectPlaying(page, 0.5)
})

test('resuming on the final frame cannot attribute a later replay to startup', async ({ page }) => {
  await page.evaluate(() => localStorage.setItem('free-flow:umbra:v1:seconds', '23.99'))
  await page.reload()
  await page.getByRole('button', { name: /^Resume/ }).click()
  const video = page.locator('video')
  await expect(video).toHaveJSProperty('ended', true)
  const details = page.getByRole('button', { name: 'Playback details' })
  const dialog = page.getByRole('dialog')
  await details.click()
  await expect(dialog).toContainText('Measurement unavailable')
  await page.keyboard.press('Escape')

  await video.evaluate((element: HTMLVideoElement) => element.play())
  await expectPlaying(page)
  await details.click()
  await expect(dialog).toContainText('Measurement unavailable')
})

test('a video error before confirmation ends startup on the selected source', async ({ page }) => {
  await withholdFrames(page)
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expectPlaying(page)
  await page.locator('video').dispatchEvent('error')
  await page.getByRole('button', { name: 'Playback details' }).click()
  await expect(page.getByRole('dialog')).toContainText('Video failed before startup')
})
