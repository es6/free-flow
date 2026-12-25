import { useLayoutEffect, useRef, useState, type Dispatch } from 'react'
import type { BufferReport } from './buffering'
import { observeStartup } from './observeStartup'
import type { MediaReport } from './startup'
import type { PlaybackPlan } from './playbackPlan'
import { assertNever, type ActivePlayback } from './playbackState'
import { usePlaybackRecovery, isPlaybackExpectedToAdvance } from './usePlaybackRecovery'
import { Button } from './ui/Button'
import { Heading } from './ui/Heading'
import styles from './App.module.css'

interface SharedPlayerProps {
  captions: boolean
  report: Dispatch<MediaReport>
  onProgress: (seconds: number) => void
}

interface PlayerProps extends SharedPlayerProps {
  state: ActivePlayback
  onRetry: () => void
  onBack: () => void
}

export const Player = ({ state, onRetry, onBack, ...videoProps }: PlayerProps) => {
  switch (state.phase) {
    case 'resolving':
      return (
        <section className={styles.viewer} role="status">
          Loading playback options…
        </section>
      )
    case 'plan-error':
      return <PlaybackError message="Could not load playback options." onAction={onRetry} />
    case 'source-error':
      return <PlaybackError message="Neither source could play." onAction={onRetry} />
    case 'interrupted':
      return (
        <PlaybackError
          message="Playback interrupted"
          actionLabel="Back to title"
          onAction={onBack}
        />
      )
    case 'starting':
    case 'selected':
      return <Video key={state.attempt} {...videoProps} {...state} />
    default:
      return assertNever(state)
  }
}

interface PlaybackErrorProps {
  message: string
  actionLabel?: string
  onAction: () => void
}

const PlaybackError = ({ message, actionLabel = 'Try again', onAction }: PlaybackErrorProps) => {
  return (
    <section className={styles.viewer} aria-label="Video player">
      <div role="alert">
        <Heading as="h2" variant="message">
          {message}
        </Heading>
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      </div>
    </section>
  )
}

interface VideoProps extends SharedPlayerProps {
  attempt: number
  startSeconds: number
  phase: 'starting' | 'selected'
  plan: PlaybackPlan
}

const Video = (props: VideoProps) => {
  const { attempt, startSeconds, phase, plan, captions, report } = props
  const [captionError, setCaptionError] = useState(false)
  const playback = usePlaybackRecovery(props)
  const stopObserving = useRef<(() => void) | null>(null)

  useLayoutEffect(() => {
    return () => stopObserving.current?.()
  }, [])

  const selectSource = (video: HTMLVideoElement, backup: string) => {
    if (phase === 'selected') {
      playback.handleMetadata(video)
      return
    }
    video.currentTime = startSeconds
    const source = video.currentSrc.endsWith(backup) ? 'backup' : 'primary'
    report({ type: 'source-selected', attempt, source })
    stopObserving.current?.()
    stopObserving.current = observeStartup(video, attempt, report)
  }

  const reportBuffering = (event: BufferReport['event'], atMs: number) => {
    if (playback.isRecovering()) {
      return
    }
    report({ type: 'buffer', attempt, event, atMs })
  }

  return (
    <section className={styles.viewer} aria-label="Video player">
      <video
        aria-label="Umbra"
        controls
        ref={playback.element}
        autoPlay
        playsInline
        muted
        onErrorCapture={({ target, currentTarget: video, timeStamp }) => {
          if (target instanceof HTMLTrackElement) {
            setCaptionError(true)
          }
          if (target !== video) {
            return
          }
          stopObserving.current?.()
          playback.handleVideoError(video, timeStamp)
        }}
        onLoadedMetadata={(event) => selectSource(event.currentTarget, plan.backup)}
        onTimeUpdate={(event) => playback.recordProgress(event.currentTarget)}
        onWaiting={({ currentTarget: video, timeStamp }) => {
          if (isPlaybackExpectedToAdvance(video)) {
            reportBuffering('waiting', timeStamp)
          }
        }}
        onPlaying={({ timeStamp }) => reportBuffering('playing', timeStamp)}
        onPause={({ currentTarget, timeStamp }) => {
          playback.handlePause(currentTarget)
          reportBuffering('interrupt', timeStamp)
        }}
        onSeeking={({ currentTarget, timeStamp }) => {
          playback.handleSeeking(currentTarget)
          reportBuffering('interrupt', timeStamp)
        }}
        onSeeked={({ currentTarget }) => playback.handleSeeked(currentTarget)}
        onEnded={({ currentTarget: video, timeStamp }) => {
          if (video.ended) {
            reportBuffering('interrupt', timeStamp)
            playback.recordProgress(video)
          }
        }}
      >
        <source src={plan.primary} type="video/mp4" />
        <source
          src={plan.backup}
          type="video/mp4"
          onError={() => report({ type: 'source-failed', attempt })}
        />
        <track
          kind="captions"
          label="English"
          srcLang="en"
          src={plan.englishCaptions}
          default={captions}
        />
      </video>
      <div className={styles.messages}>
        {playback.reconnecting && <span role="status">Reconnecting…</span>}
        {captionError && <span role="alert">English captions could not load.</span>}
      </div>
    </section>
  )
}
