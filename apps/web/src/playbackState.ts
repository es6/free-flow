import type { PlaybackPlan } from './playbackPlan'

export type Source = 'primary' | 'backup'

type Attempt = { attempt: number; startSeconds: number }

export type ActivePlayback = Attempt &
  (
    | { phase: 'resolving' }
    | { phase: 'starting'; plan: PlaybackPlan }
    // Metadata loaded from this source. It does not mean that frames are advancing.
    | { phase: 'selected'; plan: PlaybackPlan; source: Source }
    | { phase: 'plan-error' }
    | { phase: 'source-error' }
  )

// Idle keeps the last attempt ID so IDs never repeat after Back.
export type PlaybackState =
  { phase: 'idle'; attempt: number; restoreFocus: boolean } | ActivePlayback

export type PlaybackAction =
  | { type: 'play'; startSeconds: number }
  | { type: 'back' }
  | { type: 'retry'; attempt: number }
  | { type: 'resolved'; attempt: number; plan: PlaybackPlan }
  | { type: 'plan-failed'; attempt: number }
  | { type: 'source-selected'; attempt: number; source: Source }
  | { type: 'source-failed'; attempt: number }

export const initialPlayback: PlaybackState = { phase: 'idle', attempt: 0, restoreFocus: false }

export function assertNever(_value: never): never {
  throw new Error('Unhandled playback state or action')
}

export function playbackReducer(state: PlaybackState, action: PlaybackAction): PlaybackState {
  if (action.type === 'play') {
    if (state.phase !== 'idle') return state
    const { startSeconds } = action
    return { phase: 'resolving', attempt: state.attempt + 1, startSeconds }
  }
  if (state.phase === 'idle') return state
  if (action.type === 'back') return { phase: 'idle', attempt: state.attempt, restoreFocus: true }
  if (action.attempt !== state.attempt) return state

  const { attempt, startSeconds } = state
  switch (action.type) {
    case 'retry':
      if (state.phase !== 'plan-error' && state.phase !== 'source-error') return state
      return { phase: 'resolving', attempt: attempt + 1, startSeconds }
    case 'resolved':
      if (state.phase !== 'resolving') return state
      return { phase: 'starting', attempt, startSeconds, plan: action.plan }
    case 'plan-failed':
      if (state.phase !== 'resolving') return state
      return { phase: 'plan-error', attempt, startSeconds }
    case 'source-selected':
      if (state.phase !== 'starting') return state
      return { ...state, phase: 'selected', source: action.source }
    case 'source-failed':
      // Only the backup <source> reports exhaustion, even if it already supplied metadata.
      if (state.phase !== 'starting' && !(state.phase === 'selected' && state.source === 'backup'))
        return state
      return { phase: 'source-error', attempt, startSeconds }
    default:
      return assertNever(action)
  }
}
