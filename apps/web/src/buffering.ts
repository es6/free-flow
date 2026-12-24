export type Buffering = {
  count: number
  totalMs: number
  longestMs: number
} & ({ phase: 'playing' | 'excluded'; sinceMs: null } | { phase: 'waiting'; sinceMs: number })

export const initialBuffering: Buffering = {
  count: 0,
  totalMs: 0,
  longestMs: 0,
  phase: 'playing',
  sinceMs: null,
}

export type BufferReport = {
  type: 'buffer'
  attempt: number
  event: 'waiting' | 'playing' | 'interrupt'
  atMs: number
}

export const updateBuffering = (state: Buffering, { event, atMs }: BufferReport): Buffering => {
  if (event === 'waiting') {
    if (state.phase !== 'playing') {
      return state
    }
    return { ...state, phase: 'waiting', sinceMs: atMs, count: state.count + 1 }
  }

  // A seek or pause can queue another waiting event. Re-arm only on playing.
  const phase = event === 'playing' ? 'playing' : 'excluded'
  if (state.phase === phase) {
    return state
  }
  const durationMs = state.sinceMs === null ? 0 : Math.max(0, atMs - state.sinceMs)
  return {
    phase,
    sinceMs: null,
    count: state.count,
    totalMs: state.totalMs + durationMs,
    longestMs: Math.max(state.longestMs, durationMs),
  }
}
