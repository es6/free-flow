import { expect, test } from '@playwright/test'
import { observeStartup } from '../src/observeStartup'
import { initialSession, sessionReducer, type FrameReport } from '../src/startup'

const load = { type: 'load', attempt: 1, startedAtMs: 100, startSeconds: 12 } as const
const lookup = sessionReducer(initialSession, load)
const starting = sessionReducer(lookup, {
  type: 'resolved',
  attempt: 1,
  plan: { primary: '/a', backup: '/b', englishCaptions: '/c' },
})
const selected = sessionReducer(starting, { type: 'source-selected', attempt: 1, source: 'backup' })

const observeTestVideo = (seeking = false) => {
  let callback: VideoFrameRequestCallback
  let cancelled = false
  const video = Object.assign(new EventTarget(), {
    ended: false,
    paused: false,
    seeking,
    requestVideoFrameCallback(next: VideoFrameRequestCallback) {
      callback = next
      return 42
    },
    cancelVideoFrameCallback(id: number) {
      cancelled = id === 42
    },
  })
  const reports: FrameReport[] = []
  const stop = observeStartup(video as HTMLVideoElement, 1, (event) => reports.push(event))
  const frame = (mediaTime: number, presentationTime: number) => {
    callback(presentationTime + 10, { mediaTime, presentationTime } as VideoFrameCallbackMetadata)
  }
  return { video, frame, stop, reports, cancelled: () => cancelled }
}

test('advancement confirms the first presentation including lookup time', () => {
  expect(selected.startup?.status).toBe('pending')
  const { frame, reports } = observeTestVideo()
  frame(12, 350)
  frame(12, 380)
  expect(reports).toEqual([])
  frame(12.1, 420)
  frame(12.2, 450)
  const firstFrame = { type: 'advanced', attempt: 1, presentedAtMs: 350 } as const
  expect(reports).toEqual([firstFrame])
  const success = sessionReducer(selected, firstFrame)
  expect(success.startup).toEqual({ status: 'started', firstFrameMs: 250, source: 'backup' })
})

test('ignore still frames during the initial chapter seek and autoplay', () => {
  const { video, frame, reports } = observeTestVideo(true)
  video.dispatchEvent(new Event('seeking'))
  frame(0, 200)
  video.seeking = false
  frame(12, 300)
  expect(reports).toEqual([])
  video.paused = true
  frame(13, 400)
  video.paused = false
  frame(14, 500)
  expect(reports).toEqual([])
  frame(15, 600)
  expect(reports).toEqual([{ type: 'advanced', attempt: 1, presentedAtMs: 500 }])
})

test('a manual seek cannot count as playback advancement', () => {
  const { video, frame, reports } = observeTestVideo()
  frame(0, 200)
  video.dispatchEvent(new Event('seeking'))
  frame(12, 300)
  expect(reports).toEqual([{ type: 'unavailable', attempt: 1 }])
})

test('a completed chapter seek cannot hide the next manual seek', () => {
  const { video, reports } = observeTestVideo(true)
  video.seeking = false
  video.dispatchEvent(new Event('seeked'))
  video.seeking = true
  video.dispatchEvent(new Event('seeking'))
  expect(reports).toEqual([{ type: 'unavailable', attempt: 1 }])
})

test('autoplay can reveal the final frame after seeked without an ended event', () => {
  const { video, reports, cancelled } = observeTestVideo(true)
  video.seeking = false
  video.dispatchEvent(new Event('seeked'))
  expect(reports).toEqual([])

  video.ended = true
  video.dispatchEvent(new Event('playing'))
  expect(reports).toEqual([{ type: 'unavailable', attempt: 1 }])
  expect(cancelled()).toBe(true)
})

test('a pause between frames invalidates the timing even without a paused frame', () => {
  const { video, frame, reports } = observeTestVideo()
  frame(12, 300)
  video.dispatchEvent(new Event('pause'))
  frame(12.1, 30300)
  expect(reports).toEqual([{ type: 'unavailable', attempt: 1 }])
})

test('cleanup cancels the pending frame and ignores callbacks already queued', () => {
  const { frame, stop, reports, cancelled } = observeTestVideo()
  frame(12, 300)
  stop()
  expect(cancelled()).toBe(true)
  frame(13, 400)
  expect(reports).toEqual([])
})

test('Back records abandonment and a late callback cannot complete the next attempt', () => {
  const title = sessionReducer(selected, { type: 'back' })
  expect(title.startup?.status).toBe('abandoned')
  const next = sessionReducer(title, { ...load, attempt: 2, startedAtMs: 500 })
  expect(next.startup).toEqual({ status: 'pending', startedAtMs: 500 })
  const resolved = sessionReducer(next, {
    type: 'resolved',
    attempt: 2,
    plan: { primary: '/a', backup: '/b', englishCaptions: '/c' },
  })
  const retry = sessionReducer(resolved, { type: 'source-selected', attempt: 2, source: 'primary' })
  const late = { type: 'advanced', attempt: 1, presentedAtMs: 600 } as const
  expect(sessionReducer(retry, late)).toBe(retry)
})

test('Back preserves a failed lookup instead of counting it as abandoned', () => {
  const failed = sessionReducer(lookup, { type: 'plan-failed', attempt: 1 })
  expect(sessionReducer(failed, { type: 'back' }).startup?.status).toBe('plan-error')
})

test('a presentation timestamp before Play cannot produce a negative duration', () => {
  const result = sessionReducer(selected, { type: 'advanced', attempt: 1, presentedAtMs: 50 })
  expect(result.startup?.status).toBe('unavailable')
})

const started = sessionReducer(selected, { type: 'advanced', attempt: 1, presentedAtMs: 350 })
const wait = { type: 'buffer', event: 'waiting', attempt: 1, atMs: 500 } as const

const fatalError = { type: 'video-error', attempt: 1, atMs: 800 } as const

test('a fatal error ends the wait once and freezes confirmed playback details', () => {
  const waiting = sessionReducer(started, wait)
  expect(sessionReducer(waiting, { ...fatalError, attempt: 0 })).toBe(waiting)
  const failed = sessionReducer(waiting, fatalError)
  expect(failed.playback).toMatchObject({ phase: 'interrupted', source: 'backup' })
  expect(failed.startup).toBe(started.startup)
  expect(failed.buffering).toMatchObject({
    phase: 'excluded',
    count: 1,
    totalMs: 300,
    longestMs: 300,
  })
  expect(sessionReducer(failed, { ...fatalError, atMs: 900 })).toBe(failed)
  expect(sessionReducer(failed, { ...wait, event: 'playing' })).toBe(failed)
  expect(sessionReducer(failed, wait)).toBe(failed)
})

test('a selected video can fail before confirmation or without timing', () => {
  const failed = sessionReducer(selected, fatalError)
  expect(failed.playback.phase).toBe('interrupted')
  expect(failed.startup?.status).toBe('video-error')
  const untimed = sessionReducer(selected, { type: 'unavailable', attempt: 1 })
  const interrupted = sessionReducer(untimed, fatalError)
  expect(interrupted.playback.phase).toBe('interrupted')
  expect(interrupted.startup).toBe(untimed.startup)
  expect(interrupted.buffering).toBeUndefined()
})

test('only confirmed playback in the current attempt can report buffering', () => {
  expect(sessionReducer(selected, wait)).toBe(selected)
  expect(sessionReducer(started, { ...wait, attempt: 0 })).toBe(started)
  const waiting = sessionReducer(started, wait)
  const title = sessionReducer(waiting, { type: 'back' })
  expect(title.buffering).toBeUndefined()
  expect(sessionReducer(title, wait)).toBe(title)
  expect(sessionReducer(waiting, { ...load, attempt: 2 }).buffering).toBeUndefined()
})

test('duplicate waits preserve the first timestamp', () => {
  const waiting = sessionReducer(started, wait)
  expect(sessionReducer(waiting, { ...wait, atMs: 600 })).toBe(waiting)
  const resumed = sessionReducer(waiting, { ...wait, event: 'playing', atMs: 800 })
  expect(resumed.buffering).toMatchObject({ count: 1, totalMs: 300, longestMs: 300 })
  expect(resumed.startup).toBe(started.startup)
})

test('only a longer completed wait replaces the previous longest wait', () => {
  const firstWait = sessionReducer(started, wait)
  const afterFirst = sessionReducer(firstWait, { ...wait, event: 'playing', atMs: 800 })

  const shorterWait = sessionReducer(afterFirst, { ...wait, atMs: 900 })
  expect(shorterWait.buffering).toMatchObject({ count: 2, totalMs: 300, longestMs: 300 })
  const afterShorter = sessionReducer(shorterWait, { ...wait, event: 'playing', atMs: 1000 })
  expect(afterShorter.buffering).toMatchObject({ count: 2, totalMs: 400, longestMs: 300 })

  const longerWait = sessionReducer(afterShorter, { ...wait, atMs: 2000 })
  const afterLonger = sessionReducer(longerWait, { ...wait, event: 'playing', atMs: 2700 })
  expect(afterLonger.buffering).toMatchObject({ count: 3, totalMs: 1100, longestMs: 700 })
})

test('interruptions stop the clock and suppress queued waits until playback resumes', () => {
  const waiting = sessionReducer(started, wait)
  const stopped = sessionReducer(waiting, { ...wait, event: 'interrupt', atMs: 530 })
  expect(sessionReducer(stopped, { ...wait, atMs: 700 })).toBe(stopped)
  const resumed = sessionReducer(stopped, { ...wait, event: 'playing', atMs: 9000 })
  expect(resumed.buffering).toMatchObject({ count: 1, totalMs: 30, longestMs: 30 })
  expect(sessionReducer(resumed, { ...wait, atMs: 9300 }).buffering?.count).toBe(2)
})
