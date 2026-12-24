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

function observeTestVideo(seeking = false) {
  let callback: VideoFrameRequestCallback
  let cancelled = false
  const video = Object.assign(new EventTarget(), {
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
  function frame(mediaTime: number, presentationTime: number) {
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
  expect(sessionReducer(success, { type: 'video-error', attempt: 1 })).toBe(success)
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
