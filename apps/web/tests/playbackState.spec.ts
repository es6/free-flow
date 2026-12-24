import { expect, test } from '@playwright/test'
import { initialPlayback, playbackReducer } from '../src/playbackState'

const plan = {
  primary: '/fixture/primary.mp4',
  backup: '/fixture/backup.mp4',
  englishCaptions: '/umbra.en.vtt',
}
const first = playbackReducer(initialPlayback, { type: 'load', attempt: 1, startSeconds: 0 })

// Results are delivered directly, so the hook's abort guard cannot hide a missing attempt check.
test('late results from before Back are ignored by the newer lookup', () => {
  const title = playbackReducer(first, { type: 'back' })
  const next = playbackReducer(title, { type: 'load', attempt: 2, startSeconds: 12 })

  expect(next).toMatchObject({ phase: 'resolving', attempt: 2, startSeconds: 12 })
  expect(playbackReducer(next, { type: 'resolved', attempt: 1, plan })).toBe(next)
  expect(playbackReducer(next, { type: 'plan-failed', attempt: 1 })).toBe(next)
})

test('late results from a failed attempt are ignored by its retry', () => {
  const failed = playbackReducer(first, { type: 'plan-failed', attempt: 1 })
  const retry = playbackReducer(failed, { type: 'load', attempt: 2, startSeconds: 0 })

  expect(retry).toMatchObject({ phase: 'resolving', attempt: 2 })
  expect(playbackReducer(retry, { type: 'resolved', attempt: 1, plan })).toBe(retry)
  expect(playbackReducer(retry, { type: 'plan-failed', attempt: 1 })).toBe(retry)
})

test('a load cannot reuse an attempt ID after Back', () => {
  const title = playbackReducer(first, { type: 'back' })

  expect(playbackReducer(title, { type: 'load', attempt: 1, startSeconds: 12 })).toBe(title)
})

test('a source failure ends the attempt only before metadata loads', () => {
  const starting = playbackReducer(first, { type: 'resolved', attempt: 1, plan })
  const selected = playbackReducer(starting, {
    type: 'source-selected',
    attempt: 1,
    source: 'backup',
  })

  const failure = { type: 'source-failed', attempt: 1 } as const
  expect(playbackReducer(starting, failure)).toMatchObject({ phase: 'source-error' })
  expect(playbackReducer(selected, failure)).toBe(selected)
})
