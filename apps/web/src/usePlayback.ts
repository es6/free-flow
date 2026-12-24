import { useEffect, useReducer, useRef, type Dispatch } from 'react'
import { getPlaybackPlan } from './playbackPlan'
import type { SourceReport } from './playbackState'
import { initialSession, sessionReducer, type FrameReport } from './startup'

// Viewer actions start and cancel the lookup. The hook owns the one in flight.
export function usePlayback() {
  const [{ playback, startup }, dispatch] = useReducer(sessionReducer, initialSession)
  const request = useRef<AbortController | null>(null)
  const lastAttempt = useRef(0)

  useEffect(() => {
    return () => request.current?.abort()
  }, [])

  async function play(startSeconds: number) {
    const startedAtMs = readClock()
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    // Two calls before React renders again must still have different IDs.
    const attempt = ++lastAttempt.current
    dispatch({ type: 'load', attempt, startSeconds, startedAtMs })
    // Background tabs can suspend frame callbacks even during the lookup.
    document.addEventListener(
      'visibilitychange',
      () => dispatch({ type: 'unavailable', attempt }),
      {
        once: true,
        signal: controller.signal,
      },
    )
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

  // Narrowed so the player can report on its video but cannot start or settle a lookup.
  const report: Dispatch<SourceReport | FrameReport> = dispatch

  return { playback, startup, play, retry, back, report }
}

function readClock() {
  try {
    return document.hidden ? null : performance.now()
  } catch {
    return null
  }
}
