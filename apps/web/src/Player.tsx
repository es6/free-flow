import { useEffect, useState, type Dispatch } from 'react'
import { getPlaybackPlan } from './playbackPlan'
import { assertNever, type ActivePlayback, type PlaybackAction } from './playbackState'
import styles from './App.module.css'

type Props = {
  state: ActivePlayback
  captions: boolean
  dispatch: Dispatch<PlaybackAction>
  onProgress: (seconds: number) => void
}

// Mounted once per attempt, so the video and caption error start fresh on retry.
export function Player({ state, captions, dispatch, onProgress }: Props) {
  const [captionError, setCaptionError] = useState(false)
  const { phase, attempt, startSeconds } = state

  useEffect(() => {
    if (phase !== 'resolving') return
    const controller = new AbortController()
    getPlaybackPlan('umbra', controller.signal).then(
      (plan) => {
        if (!controller.signal.aborted) dispatch({ type: 'resolved', attempt, plan })
      },
      () => {
        if (!controller.signal.aborted) dispatch({ type: 'plan-failed', attempt })
      },
    )
    return () => controller.abort()
  }, [phase, attempt, dispatch])

  function selectSource(video: HTMLVideoElement, backup: string) {
    video.currentTime = startSeconds
    const source = video.currentSrc.endsWith(backup) ? 'backup' : 'primary'
    dispatch({ type: 'source-selected', attempt, source })
  }

  function recordProgress(video: HTMLVideoElement) {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) return
    onProgress(video.ended ? 0 : video.currentTime)
  }

  switch (state.phase) {
    case 'resolving':
      return (
        <section className={styles.viewer} role="status">
          Loading playback options…
        </section>
      )
    case 'plan-error':
    case 'source-error':
      return (
        <section className={styles.viewer} aria-label="Video player">
          <div role="alert">
            <h2>
              {state.phase === 'plan-error'
                ? 'Could not load playback options.'
                : 'Neither source could play.'}
            </h2>
            <button className={styles.play} onClick={() => dispatch({ type: 'retry', attempt })}>
              Try again
            </button>
          </div>
        </section>
      )
    case 'starting':
    case 'selected': {
      const { plan } = state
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
              if (event.target instanceof HTMLTrackElement) setCaptionError(true)
            }}
            onLoadedMetadata={(event) => selectSource(event.currentTarget, plan.backup)}
            onTimeUpdate={(event) => recordProgress(event.currentTarget)}
            onEnded={() => onProgress(0)}
          >
            <source src={plan.primary} type="video/mp4" />
            <source
              src={plan.backup}
              type="video/mp4"
              onError={() => dispatch({ type: 'source-failed', attempt })}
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
    default:
      return assertNever(state)
  }
}
