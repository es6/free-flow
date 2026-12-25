import { useLayoutEffect, useRef, useState, type Dispatch } from 'react'
import type { MediaReport } from './startup'
import { assertNever } from './playbackState'
import { recoveryDeadlineMs, recoveryProgress, retryStarts } from './recovery'

interface PlaybackOptions {
  attempt: number
  phase: 'starting' | 'selected'
  report: Dispatch<MediaReport>
  onProgress: (seconds: number) => void
}

type Recovery = {
  phase: 'loading' | 'resuming'
  deadline: number
  seconds: number
  anchor: number | null
  rate: number
  timer: number
}

export const isPlaybackExpectedToAdvance = (video: HTMLVideoElement) =>
  !video.paused && !video.seeking && !video.ended && !video.error

export const usePlaybackRecovery = (options: PlaybackOptions) => {
  const { attempt, phase, report, onProgress } = options
  const [reconnecting, setReconnecting] = useState(false)
  const element = useRef<HTMLVideoElement>(null)
  const recovery = useRef<Recovery | null>(null)
  const retryTimestamps = useRef<number[]>([])

  useLayoutEffect(() => {
    const video = element.current!
    return () => {
      clearTimeout(recovery.current?.timer)
      recovery.current = null
      // Layout cleanup runs before React detaches the video.
      queueMicrotask(() => {
        if (!video.isConnected) {
          video.pause()
          video.querySelectorAll('source').forEach((source) => source.remove())
          video.removeAttribute('src')
          video.load()
        }
      })
    }
  }, [])

  const finishRecovery = () => {
    clearTimeout(recovery.current?.timer)
    recovery.current = null
    setReconnecting(false)
  }
  const interrupt = (atMs: number) => {
    finishRecovery()
    report({ type: 'video-error', attempt, atMs })
  }
  const handleVideoError = (video: HTMLVideoElement, atMs: number) => {
    if (video !== element.current || (!video.error && retryTimestamps.current.length > 0)) {
      return
    }
    const now = performance.now()
    const played = video.played
    const updatedTimestamps = retryStarts(retryTimestamps.current, now, {
      network: video.error?.code === MediaError.MEDIA_ERR_NETWORK,
      advanced: played.length > 0 && played.end(0) > played.start(0),
      paused: video.paused,
      ended: video.ended,
      reconnecting: !!recovery.current,
    })
    if (!recovery.current && (video.seeking || played.length)) {
      onProgress(video.ended ? 0 : video.currentTime)
    }
    if (!updatedTimestamps || phase !== 'selected') {
      interrupt(atMs)
      return
    }
    retryTimestamps.current = updatedTimestamps
    report({ type: 'unavailable', attempt })
    report({ type: 'buffer', attempt, event: 'interrupt', atMs })
    const retry: Recovery = {
      phase: 'loading',
      seconds: video.currentTime,
      rate: video.playbackRate,
      anchor: null,
      deadline: now + recoveryDeadlineMs,
      timer: window.setTimeout(() => {
        if (recovery.current === retry) {
          interrupt(performance.now())
        }
      }, recoveryDeadlineMs),
    }
    recovery.current = retry
    setReconnecting(true)
    video.autoplay = false
    video.src = video.currentSrc
  }

  const resumePlayback = async (video: HTMLVideoElement, retry: Recovery) => {
    retry.phase = 'resuming'
    video.playbackRate = retry.rate
    video.currentTime = retry.seconds
    try {
      await video.play()
    } catch (error) {
      if (recovery.current !== retry) {
        return
      }
      if (
        error instanceof DOMException &&
        error.name === 'AbortError' &&
        video.paused &&
        !video.error
      ) {
        finishRecovery()
        return
      }
      interrupt(performance.now())
    }
  }

  const handleMetadata = (video: HTMLVideoElement) => {
    const retry = recovery.current
    if (retry?.phase === 'loading') {
      void resumePlayback(video, retry)
    }
  }

  const recordProgress = (video: HTMLVideoElement) => {
    if (video.error || video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) {
      return
    }
    const retry = recovery.current
    if (video.ended) {
      finishRecovery()
      onProgress(0)
      return
    }
    if (retry?.phase === 'loading') {
      return
    }
    if (retry?.phase === 'resuming') {
      const now = performance.now()
      const progress = recoveryProgress(
        now,
        retry,
        isPlaybackExpectedToAdvance(video),
        video.currentTime,
      )
      switch (progress) {
        case 'expired':
          interrupt(now)
          return
        case 'pending':
          return
        case 'advanced':
          finishRecovery()
          report({ type: 'buffer', attempt, event: 'playing', atMs: now })
          break
        default:
          return assertNever(progress)
      }
    }
    onProgress(video.currentTime)
  }

  const handleSeeking = (video: HTMLVideoElement) => {
    const retry = recovery.current
    if (retry?.phase === 'resuming' && video.seeking) {
      retry.anchor = null
      retry.seconds = video.currentTime
      onProgress(retry.seconds)
    }
  }

  const handleSeeked = (video: HTMLVideoElement) => {
    const retry = recovery.current
    if (retry?.phase === 'resuming' && !video.seeking) {
      retry.anchor = video.currentTime
      if (video.ended) {
        recordProgress(video)
      }
    }
  }

  const handlePause = (video: HTMLVideoElement) => {
    if (video.paused && !video.error && recovery.current?.phase === 'resuming') {
      finishRecovery()
    }
  }

  return {
    element,
    reconnecting,
    handleVideoError,
    handleMetadata,
    recordProgress,
    isRecovering: () => recovery.current !== null,
    handleSeeking,
    handleSeeked,
    handlePause,
  }
}
