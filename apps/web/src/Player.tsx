import { useState, type Dispatch } from 'react'
import type { PlaybackPlan } from './playbackPlan'
import { assertNever, type ActivePlayback, type SourceReport } from './playbackState'
import { Button } from './ui/Button'
import { Heading } from './ui/Heading'
import styles from './App.module.css'

type Props = {
  state: ActivePlayback
  captions: boolean
  report: Dispatch<SourceReport>
  onRetry: () => void
  onProgress: (seconds: number) => void
}

export function Player({ state, onRetry, ...videoProps }: Props) {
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
    // One element for both phases, so selecting a source does not remount the video.
    case 'starting':
    case 'selected':
      return <Video {...videoProps} {...state} />
    default:
      return assertNever(state)
  }
}

function PlaybackError({ message, onRetry }: { message: string; onRetry: () => void }) {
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

type VideoProps = Pick<Props, 'captions' | 'report' | 'onProgress'> & {
  attempt: number
  startSeconds: number
  plan: PlaybackPlan
}

function Video({ attempt, startSeconds, plan, captions, report, onProgress }: VideoProps) {
  const [captionError, setCaptionError] = useState(false)

  function selectSource(video: HTMLVideoElement, backup: string) {
    video.currentTime = startSeconds
    const source = video.currentSrc.endsWith(backup) ? 'backup' : 'primary'
    report({ type: 'source-selected', attempt, source })
  }

  function recordProgress(video: HTMLVideoElement) {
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
          // Track errors do not bubble. Losing the caption file still leaves playable video.
          if (event.target instanceof HTMLTrackElement) {
            setCaptionError(true)
          }
        }}
        onLoadedMetadata={(event) => selectSource(event.currentTarget, plan.backup)}
        onTimeUpdate={(event) => recordProgress(event.currentTarget)}
        onEnded={() => onProgress(0)}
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
