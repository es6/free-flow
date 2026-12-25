import { expect, test } from '@playwright/test'
import { recoveryProgress, retryStarts } from '../src/recovery'

const networkFailure = {
  network: true,
  advanced: true,
  paused: false,
  ended: false,
  reconnecting: false,
}

test('a seek inside a merged played range needs fresh clock advancement', () => {
  const retry = { seconds: 5.2, deadline: 5100, anchor: 5.2 }
  expect(recoveryProgress(200, { ...retry, anchor: null }, true, 5.535)).toBe('pending')
  expect(recoveryProgress(300, retry, true, 5.2)).toBe('pending')
  expect(recoveryProgress(400, retry, false, 5.535)).toBe('pending')
  expect(recoveryProgress(5099, retry, true, 5.535)).toBe('advanced')
  expect(recoveryProgress(5100, retry, true, 5.535)).toBe('expired')
})

test('a wrong seek position or the seek jump alone cannot confirm recovery', () => {
  const retry = { seconds: 13, deadline: 5100, anchor: 13.01 }
  expect(recoveryProgress(200, retry, true, 13.01)).toBe('pending')
  expect(recoveryProgress(250, { ...retry, anchor: 13.05 }, true, 13.2)).toBe('advanced')
  expect(recoveryProgress(300, { ...retry, anchor: 15 }, true, 15.5)).toBe('pending')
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
