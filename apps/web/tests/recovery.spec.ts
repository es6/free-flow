import { expect, test } from '@playwright/test'
import { recoveryProgress, retryStarts } from '../src/recovery'

const networkFailure = {
  network: true,
  advanced: true,
  paused: false,
  ended: false,
  reconnecting: false,
}

test('only playback from the intended position before the deadline finishes recovery', () => {
  const retry = { seconds: 13, deadline: 5100 }
  const range = (start: number, end: number) => ({ length: 1, start: () => start, end: () => end })
  expect(recoveryProgress(200, retry, true, range(0, 13))).toBe('pending')
  expect(recoveryProgress(300, retry, true, range(13, 13))).toBe('pending')
  expect(recoveryProgress(400, retry, false, range(13, 14))).toBe('pending')
  expect(recoveryProgress(5099, retry, true, range(13, 14))).toBe('advanced')
  expect(recoveryProgress(5100, retry, true, range(13, 14))).toBe('expired')
})

for (const [reason, change] of [
  ['decode failure', { network: false }],
  ['metadata only', { advanced: false }],
  ['paused', { paused: true }],
  ['ended', { ended: true }],
  ['retry still starting', { reconnecting: true }],
] as const) {
  test(`no retry for ${reason}`, () => {
    expect(retryStarts([], 0, { ...networkFailure, ...change })).toBeNull()
  })
}

test('two retry starts are charged until each reaches five minutes', () => {
  expect(retryStarts([], 10, networkFailure)).toEqual([10])
  expect(retryStarts([10], 20, networkFailure)).toEqual([10, 20])
  expect(retryStarts([10, 20], 300009, networkFailure)).toBeNull()
  expect(retryStarts([10, 20], 300010, networkFailure)).toEqual([20, 300010])
  expect(retryStarts([10, 20], 300020, networkFailure)).toEqual([300020])
})
