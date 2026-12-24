import { useLayoutEffect, useRef, useState, type Dispatch } from 'react'
import type { BufferReport } from './buffering'
import type { MediaReport } from './startup'
import { observeStartup } from './observeStartup'
import type { PlaybackPlan } from './playbackPlan'
import { assertNever, type ActivePlayback } from './playbackState'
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
}

export const Player = ({ state, onRetry, ...videoProps }: PlayerProps) => {
  switch (state.phase) {
    case 'resolving':
      return (
        <section className={styles.viewer} role="status">
          Loading playback options…
        </section>
      )
    case 'plan-error':
      return <PlaybackError message="Could not load playback options." onRetry={onRetry} />
    case 'source-error':
      return <PlaybackError message="Neither source could play." onRetry={onRetry} />
    case 'starting':
    case 'selected':
      return <Video {...videoProps} {...state} />
    default:
      return assertNever(state)
  }
}

const PlaybackError = ({ message, onRetry }: { message: string; onRetry: () => void }) => {
  return (
    <section className={styles.viewer} aria-label="Video player">
      <div role="alert">
        <Heading as="h2" variant="message">
          {message}
        </Heading>
        <Button variant="primary" onClick={onRetry}>
          Try again
        </Button>
      </div>
    </section>
  )
}

interface VideoProps extends SharedPlayerProps {
  attempt: number
  startSeconds: number
  plan: PlaybackPlan
}

type StopObserving = () => void

const isPlaybackExpectedToAdvance = (video: HTMLVideoElement) =>
  !video.paused && !video.seeking && !video.ended && !video.error

const Video = ({ attempt, startSeconds, plan, captions, report, onProgress }: VideoProps) => {
  const [captionError, setCaptionError] = useState(false)
  const stopObserving = useRef<StopObserving | null>(null)

  useLayoutEffect(() => {
    return () => stopObserving.current?.()
  }, [])

  const selectSource = (video: HTMLVideoElement, backup: string) => {
    video.currentTime = startSeconds
    const source = video.currentSrc.endsWith(backup) ? 'backup' : 'primary'
    report({ type: 'source-selected', attempt, source })
    stopObserving.current?.()
    stopObserving.current = observeStartup(video, attempt, report)
  }

  const reportBuffering = (event: BufferReport['event'], atMs: number) => {
    report({ type: 'buffer', attempt, event, atMs })
  }

  const recordProgress = (video: HTMLVideoElement) => {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) {
      return
    }
    onProgress(video.ended ? 0 : video.currentTime)
  }

  return (
    <section className={styles.viewer} aria-label="Video player">
      <video
        aria-label="Umbra"
        controls
        autoPlay
        playsInline
        muted
        onErrorCapture={(event) => {
          if (event.target === event.currentTarget) {
            stopObserving.current?.()
            reportBuffering('interrupt', event.timeStamp)
            report({ type: 'video-error', attempt })
          }
          if (event.target instanceof HTMLTrackElement) {
            setCaptionError(true)
          }
        }}
        onLoadedMetadata={(event) => selectSource(event.currentTarget, plan.backup)}
        onTimeUpdate={(event) => recordProgress(event.currentTarget)}
        onWaiting={({ currentTarget: video, timeStamp }) => {
          if (isPlaybackExpectedToAdvance(video)) {
            reportBuffering('waiting', timeStamp)
          }
        }}
        onPlaying={({ timeStamp }) => reportBuffering('playing', timeStamp)}
        onPause={({ timeStamp }) => reportBuffering('interrupt', timeStamp)}
        onSeeking={({ timeStamp }) => reportBuffering('interrupt', timeStamp)}
        onEnded={({ timeStamp }) => {
          reportBuffering('interrupt', timeStamp)
          onProgress(0)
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
      {captionError && (
        <span role="alert" className={styles.error}>
          English captions could not load.
        </span>
      )}
    </section>
  )
}
