import { initialBuffering, updateBuffering, type Buffering, type BufferReport } from './buffering'
import {
  initialPlayback,
  playbackReducer,
  type PlaybackAction,
  type PlaybackState,
  type Source,
  type SourceReport,
} from './playbackState'

export type Startup =
  | { status: 'pending'; startedAtMs: number }
  | { status: 'started'; source: Source; firstFrameMs: number }
  | { status: 'plan-error' | 'source-error' | 'video-error' | 'abandoned' | 'unavailable' }

export type FrameReport =
  | { type: 'advanced'; attempt: number; presentedAtMs: number }
  | { type: 'unavailable'; attempt: number }

export type MediaReport = SourceReport | FrameReport | BufferReport

type Action =
  | Exclude<PlaybackAction, { type: 'load' }>
  | { type: 'load'; attempt: number; startSeconds: number; startedAtMs: number | null }
  | FrameReport
  | BufferReport

interface Session {
  playback: PlaybackState
  startup: Startup | null
  buffering?: Buffering
}

export const initialSession: Session = { playback: initialPlayback, startup: null }

const applyFrameReport = (state: Session, report: FrameReport): Session => {
  const { playback, startup } = state
  if (startup?.status !== 'pending' || playback.attempt !== report.attempt) {
    return state
  }
  if (report.type !== 'advanced') {
    return { playback, startup: { status: report.type } }
  }
  if (playback.phase !== 'selected') {
    return state
  }
  const firstFrameMs = report.presentedAtMs - startup.startedAtMs
  if (firstFrameMs < 0) {
    return { playback, startup: { status: 'unavailable' } }
  }
  return {
    playback,
    buffering: initialBuffering,
    startup: { status: 'started', source: playback.source, firstFrameMs },
  }
}

export const sessionReducer = (state: Session, action: Action): Session => {
  if (action.type === 'buffer') {
    if (
      state.playback.phase !== 'selected' ||
      !state.buffering ||
      state.playback.attempt !== action.attempt
    ) {
      return state
    }
    const buffering = updateBuffering(state.buffering, action)
    return buffering === state.buffering ? state : { ...state, buffering }
  }
  if (action.type === 'advanced' || action.type === 'unavailable') {
    return applyFrameReport(state, action)
  }

  const playback = playbackReducer(state.playback, action)
  if (playback === state.playback) {
    return state
  }
  if (action.type === 'load') {
    const { startedAtMs } = action
    const startup: Startup =
      startedAtMs !== null ? { status: 'pending', startedAtMs } : { status: 'unavailable' }
    return { playback, startup }
  }

  const { startup, buffering } = state
  if (action.type === 'video-error') {
    return {
      playback,
      startup: startup?.status === 'pending' ? { status: 'video-error' } : startup,
      buffering:
        buffering && updateBuffering(buffering, { ...action, type: 'buffer', event: 'interrupt' }),
    }
  }
  if (startup?.status !== 'pending') {
    return { playback, startup }
  }
  if (playback.phase === 'idle') {
    return { playback, startup: { status: 'abandoned' } }
  }
  if (playback.phase === 'plan-error' || playback.phase === 'source-error') {
    return { playback, startup: { status: playback.phase } }
  }
  return { playback, startup }
}
