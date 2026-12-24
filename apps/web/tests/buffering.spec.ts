import { expect, test, type Locator, type Page } from '@playwright/test'

// Chrome can decode the beginning of this fast-start MP4 before it has the rest.
// Hold the follow-up byte range so the media element itself runs out of frames.
async function holdRemainder(page: Page) {
  const path = '/fixture/backup.mp4'
  const response = await page.request.get(path)
  const movie = await response.body()
  // Enough for several seconds, stopping before the crescent cue at 6.5 s.
  const prefix = movie.subarray(0, Math.floor(movie.length / 5))
  let release!: () => void
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })

  await page.route(path, async (route) => {
    if (route.request().headers().range === 'bytes=0-') {
      await route.fulfill({
        status: 206,
        contentType: 'video/mp4',
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Range': `bytes 0-${prefix.length - 1}/${movie.length}`,
        },
        body: prefix,
      })
      return
    }
    await gate
    await route.continue()
  })
  return release
}

async function playUntilBuffering(video: Locator) {
  // Autoplay can wait for enough data to play through the entire clip.
  await video.evaluate((player: HTMLVideoElement) => {
    player.playbackRate = 2
    return player.play()
  })

  await expect
    .poll(() =>
      video.evaluate((player: HTMLVideoElement) => {
        return (
          player.currentTime > 0.5 &&
          player.readyState < player.HAVE_FUTURE_DATA &&
          !player.paused &&
          !player.seeking
        )
      }),
    )
    .toBe(true)
  return video.evaluate((player: HTMLVideoElement) => ({
    time: player.currentTime,
    source: player.currentSrc,
  }))
}

function currentEnglishCue(video: Locator) {
  return video.evaluate((player: HTMLVideoElement) => {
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
}

test('a midstream wait resumes on the same source with synchronized English captions', async ({
  page,
}) => {
  const release = await holdRemainder(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const video = page.locator('video')
  const stopped = await playUntilBuffering(video)
  const originalVideo = await video.elementHandle()
  expect(stopped.source).toMatch(/\/backup\.mp4$/)
  expect(stopped.time).toBeLessThan(6.5)

  await page.getByRole('button', { name: 'Playback details' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('1 wait · active')).toBeVisible()
  const startup = dialog.getByText(/\d+ ms to first playing frame/)
  const firstFrame = await startup.innerText()

  release()
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(stopped.time + 0.5)
  await expect(dialog.getByText('1 wait', { exact: true })).toBeVisible()
  const durations = dialog.getByText(/^[1-9]\d* ms$/)
  await expect(durations).toHaveCount(2)
  const [total, longest] = await durations.allTextContents()
  expect(total).toBe(longest)
  await expect(startup).toHaveText(firstFrame)
  expect(await video.evaluate((current, original) => current === original, originalVideo)).toBe(
    true,
  )
  await expect(video).toHaveJSProperty('currentSrc', stopped.source)
  await expect.poll(() => currentEnglishCue(video)).toBe('Sunlight narrows to a crescent.')
})

test('a seek during playback does not count as buffering', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  await page.getByRole('button', { name: 'Playback details' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('0 waits', { exact: true })).toBeVisible()

  const video = page.locator('video')
  await video.evaluate((player: HTMLVideoElement) => {
    player.currentTime = 16
  })
  await expect
    .poll(() => video.evaluate((player: HTMLVideoElement) => player.currentTime))
    .toBeGreaterThan(16.2)
  await expect(dialog.getByText('0 waits', { exact: true })).toBeVisible()
})

test('pausing during buffering closes the wait before more bytes arrive', async ({ page }) => {
  const release = await holdRemainder(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Play', exact: true }).click()
  const video = page.locator('video')
  const stopped = await playUntilBuffering(video)
  await page.getByRole('button', { name: 'Playback details' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('1 wait · active')).toBeVisible()

  await video.evaluate((player: HTMLVideoElement) => player.pause())
  await expect(dialog.getByText('1 wait', { exact: true })).toBeVisible()
  const durations = dialog.getByText(/^\d+ ms$/)
  await expect(durations).toHaveCount(2)
  const beforeResume = await durations.allTextContents()

  release()
  await video.evaluate((player: HTMLVideoElement) => player.play())
  await expect
    .poll(() => video.evaluate((player: HTMLVideoElement) => player.currentTime))
    .toBeGreaterThan(stopped.time + 0.5)
  await expect(durations).toHaveText(beforeResume)
  await expect(dialog.getByText('1 wait', { exact: true })).toBeVisible()
})
