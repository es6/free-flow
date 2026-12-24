import type { PlaybackPlan } from './playbackPlan'

export type Source = 'primary' | 'backup'

type Attempt = { attempt: number; startSeconds: number }

export type ActivePlayback = Attempt &
  (
    | { phase: 'resolving' }
    | { phase: 'starting'; plan: PlaybackPlan }
    // Metadata loaded from this source. It does not mean that frames are advancing.
    | { phase: 'selected'; plan: PlaybackPlan; source: Source }
    | { phase: 'interrupted'; source: Source }
    | { phase: 'plan-error' }
    | { phase: 'source-error' }
  )

// Idle keeps the last attempt ID so IDs never repeat after Back.
export type PlaybackState =
  { phase: 'idle'; attempt: number; restoreFocus: boolean } | ActivePlayback

export type SourceReport =
  | { type: 'source-selected'; attempt: number; source: Source }
  | { type: 'source-failed'; attempt: number }
  | { type: 'video-error'; attempt: number; atMs: number }

export type PlaybackAction =
  | { type: 'load'; attempt: number; startSeconds: number }
  | { type: 'back' }
  | { type: 'resolved'; attempt: number; plan: PlaybackPlan }
  | { type: 'plan-failed'; attempt: number }
  | SourceReport

export const initialPlayback: PlaybackState = { phase: 'idle', attempt: 0, restoreFocus: false }

export const assertNever = (_value: never): never => {
  throw new Error('Unhandled playback state or action')
}

export const playbackReducer = (state: PlaybackState, action: PlaybackAction): PlaybackState => {
  if (action.type === 'load') {
    if (action.attempt <= state.attempt) {
      return state
    }
    const { attempt, startSeconds } = action
    return { phase: 'resolving', attempt, startSeconds }
  }
  if (state.phase === 'idle') {
    return state
  }
  if (action.type === 'back') {
    return { phase: 'idle', attempt: state.attempt, restoreFocus: true }
  }
  if (action.attempt !== state.attempt) {
    return state
  }

  const { attempt, startSeconds } = state
  switch (action.type) {
    case 'resolved':
      if (state.phase === 'resolving') {
        return { phase: 'starting', attempt, startSeconds, plan: action.plan }
      }
      return state
    case 'plan-failed':
      if (state.phase === 'resolving') {
        return { phase: 'plan-error', attempt, startSeconds }
      }
      return state
    case 'source-selected':
      if (state.phase === 'starting') {
        return { ...state, phase: 'selected', source: action.source }
      }
      return state
    case 'video-error':
      if (state.phase === 'selected') {
        return { phase: 'interrupted', attempt, startSeconds, source: state.source }
      }
      return state
    case 'source-failed':
      if (state.phase === 'starting') {
        return { phase: 'source-error', attempt, startSeconds }
      }
      return state
    default:
      return assertNever(action)
  }
}
