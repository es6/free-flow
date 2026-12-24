import { expect, test } from '@playwright/test'
import { initialPlayback, playbackReducer } from '../src/playbackState'

test('an old plan cannot win while a new chapter or retry is still resolving', () => {
  const first = playbackReducer(initialPlayback, { type: 'play', startSeconds: 0 })
  const title = playbackReducer(first, { type: 'back' })
  const chapter = playbackReducer(title, { type: 'play', startSeconds: 12 })
  const failed = playbackReducer(chapter, { type: 'plan-failed', attempt: chapter.attempt })
  const retry = playbackReducer(failed, { type: 'retry', attempt: chapter.attempt })
  const plan = {
    primary: '/fixture/primary.mp4',
    backup: '/fixture/backup.mp4',
    englishCaptions: '/umbra.en.vtt',
  }

  // Deliver directly so the fetch abort guard cannot mask a missing attempt check.
  for (const [old, current] of [
    [first, chapter],
    [chapter, retry],
  ] as const) {
    expect(current).toMatchObject({ phase: 'resolving', startSeconds: 12 })
    const attempt = old.attempt
    expect(playbackReducer(current, { type: 'resolved', attempt, plan })).toEqual(current)
    expect(playbackReducer(current, { type: 'plan-failed', attempt })).toEqual(current)
  }
})
