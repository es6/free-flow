import { useEffect, useReducer, useRef, type Dispatch } from 'react'
import { getPlaybackPlan } from './playbackPlan'
import { initialPlayback, playbackReducer, type SourceReport } from './playbackState'

// Viewer actions start and cancel the lookup. The hook owns the one in flight.
export function usePlayback() {
  const [playback, dispatch] = useReducer(playbackReducer, initialPlayback)
  const request = useRef<AbortController | null>(null)
  const lastAttempt = useRef(0)

  useEffect(() => {
    return () => request.current?.abort()
  }, [])

  async function play(startSeconds: number) {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    // Two calls before React renders again must still have different IDs.
    const attempt = ++lastAttempt.current
    dispatch({ type: 'load', attempt, startSeconds })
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
  const report: Dispatch<SourceReport> = dispatch

  return { playback, play, retry, back, report }
}
