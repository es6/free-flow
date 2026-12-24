interface BufferTotals {
  count: number
  totalMs: number
  longestMs: number
}

type BufferPhase =
  | { phase: 'playing' | 'excluded'; waitStartedAtMs: null }
  | { phase: 'waiting'; waitStartedAtMs: number }

export type Buffering = BufferTotals & BufferPhase

export const initialBuffering: Buffering = {
  count: 0,
  totalMs: 0,
  longestMs: 0,
  phase: 'playing',
  waitStartedAtMs: null,
}

export type BufferReport = {
  type: 'buffer'
  attempt: number
  event: 'waiting' | 'playing' | 'interrupt'
  atMs: number
}

export const updateBuffering = (state: Buffering, report: BufferReport): Buffering => {
  const { event, atMs } = report
  if (event === 'waiting') {
    if (state.phase !== 'playing') {
      return state
    }
    return { ...state, phase: 'waiting', waitStartedAtMs: atMs, count: state.count + 1 }
  }

  // A seek or pause can queue another waiting event before playback resumes.
  const nextPhase = event === 'interrupt' ? 'excluded' : event
  if (state.phase === nextPhase) {
    return state
  }
  const durationMs = state.phase === 'waiting' ? Math.max(0, atMs - state.waitStartedAtMs) : 0
  return {
    phase: nextPhase,
    waitStartedAtMs: null,
    count: state.count,
    totalMs: state.totalMs + durationMs,
    longestMs: Math.max(state.longestMs, durationMs),
  }
}
