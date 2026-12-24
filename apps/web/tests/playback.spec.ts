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
        if (track?.mode !== 'showing' || track.language !== 'en') return null
        return (track.activeCues?.[0] as VTTCue | undefined)?.text
      }),
    )
    .toBe(text)
}

declare global {
  interface Window {
    abandoned: { signal: AbortSignal; settle: () => void }
  }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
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

  // Pause before seeking so the timing assertions don't depend on CI speed.
  await player.evaluate((video: HTMLVideoElement) => video.pause())
  await expectCue(page, 12, 'Totality.')
  await expectCue(page, 8, 'Sunlight narrows to a crescent.')
  await page.getByRole('button', { name: 'Playback details' }).click()
  await expect(page.getByRole('dialog')).toContainText('Backup selected')
  await expect(player).toHaveJSProperty('paused', true)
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

test('when both sources fail the viewer can retry without refreshing', async ({ page }) => {
  const details = page.getByRole('button', { name: 'Playback details' })
  const dialog = page.getByRole('dialog')
  await page.route('**/fixture/backup.mp4', (route) => route.fulfill({ status: 503 }))
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Neither source could play')
  await details.click()
  await expect(dialog).toContainText('Both sources failed')
  await page.keyboard.press('Escape')
  await page.unroute('**/fixture/backup.mp4')
  await page.getByRole('button', { name: 'Try again' }).click()
  await expectPlaying(page)
  await details.click()
  await expect(dialog).toContainText('Backup selected')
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
  await expect(page.getByRole('alert')).toContainText('Could not load playback options')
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

for (const outcome of ['failure', 'success'] as const) {
  test(`a late ${outcome} from an abandoned attempt leaves the next one playing`, async ({
    page,
  }) => {
    // Hold the first plan request and ignore its cancellation, so it can still finish later.
    await page.evaluate((outcome) => {
      const realFetch = window.fetch
      window.fetch = (input, init) => {
        if (input !== '/api/playback/umbra') return realFetch(input, init)
        window.fetch = realFetch
        const signal = init?.signal
        if (!signal) throw new Error('Missing playback cancellation signal')
        return new Promise((resolve, reject) => {
          const plan = {
            primary: '/fixture/primary.mp4',
            backup: '/fixture/stale.mp4',
            englishCaptions: '/stale.en.vtt',
          }
          const settle = () =>
            outcome === 'success'
              ? resolve(Response.json(plan))
              : reject(new TypeError('Late failure'))
          window.abandoned = { signal, settle }
        })
      }
    }, outcome)

    const play = page.getByRole('button', { name: 'Play', exact: true })
    const details = page.getByRole('button', { name: 'Playback details' })
    const dialog = page.getByRole('dialog')
    await play.click()
    await page.waitForFunction(() => Boolean(window.abandoned))
    await expect(page.getByRole('status')).toContainText('Loading playback options')
    await page.getByRole('button', { name: 'Umbra' }).click()
    await expect(play).toBeFocused()
    expect(await page.evaluate(() => window.abandoned.signal.aborted)).toBe(true)
    await details.click()
    await expect(dialog).toContainText('Waiting for playback')
    await page.keyboard.press('Escape')

    await page.getByRole('button', { name: 'Play Totality' }).click()
    await expectPlaying(page, 12)
    const before = await page.locator('video').evaluate((video: HTMLVideoElement) => {
      const time = video.currentTime
      window.abandoned.settle()
      return time
    })
    await expectPlaying(page, before)
    await expect(page.locator('video')).toHaveJSProperty(
      'currentSrc',
      new URL('/fixture/backup.mp4', page.url()).href,
    )
    await expect(page.getByRole('alert')).toHaveCount(0)
    await details.click()
    await expect(dialog).toContainText('Backup selected')
    await page.keyboard.press('Escape')
    await page.locator('video').evaluate((video: HTMLVideoElement) => video.pause())
    await expectCue(page, 12, 'Totality.')
  })
}

const validPlan = {
  primary: '/fixture/primary.mp4',
  backup: '/fixture/backup.mp4',
  englishCaptions: '/umbra.en.vtt',
}

for (const [flaw, json] of [
  ['repeats a source', { ...validPlan, backup: validPlan.primary }],
  ['escapes the fixture directory', { ...validPlan, backup: '/fixture/../other.mp4' }],
  ['points captions off-site', { ...validPlan, englishCaptions: '//example.invalid/umbra.en.vtt' }],
] as const) {
  test(`a plan that ${flaw} never reaches the player`, async ({ page }) => {
    await page.route('**/api/playback/umbra', (route) => route.fulfill({ json }))
    await page.getByRole('button', { name: 'Play', exact: true }).click()
    await expect(page.getByRole('alert')).toContainText('Could not load playback options')
    await expect(page.locator('video')).toHaveCount(0)
  })
}
