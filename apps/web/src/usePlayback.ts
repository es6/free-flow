import { useEffect, useReducer, useRef, type Dispatch } from 'react'
import { getPlaybackPlan } from './playbackPlan'
import type { SourceReport } from './playbackState'
import { initialSession, sessionReducer, type FrameReport } from './startup'

export function usePlayback() {
  const [{ playback, startup }, dispatch] = useReducer(sessionReducer, initialSession)
  const request = useRef<AbortController | null>(null)
  const lastAttempt = useRef(0)

  useEffect(() => {
    return () => request.current?.abort()
  }, [])

  async function play(startSeconds: number) {
    const startedAtMs = document.hidden ? null : performance.now()
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    const attempt = ++lastAttempt.current
    dispatch({ type: 'load', attempt, startSeconds, startedAtMs })
    if (startedAtMs !== null) {
      const invalidateTiming = () => dispatch({ type: 'unavailable', attempt })
      document.addEventListener('visibilitychange', invalidateTiming, {
        once: true,
        signal: controller.signal,
      })
    }
    try {
      const plan = await getPlaybackPlan('umbra', controller.signal)
      if (!controller.signal.aborted) {
        dispatch({ type: 'resolved', attempt, plan })
      }
    } catch {
      if (!controller.signal.aborted) {
        dispatch({ type: 'plan-failed', attempt })
      }
    }
  }

  function retry() {
    if (playback.phase === 'plan-error' || playback.phase === 'source-error') {
      void play(playback.startSeconds)
    }
  }

  function back() {
    request.current?.abort()
    dispatch({ type: 'back' })
  }

  const report: Dispatch<SourceReport | FrameReport> = dispatch

  return { playback, startup, play, retry, back, report }
}
