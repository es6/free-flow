import { useEffect, useState } from 'react'
import { getPlaybackPlan, type PlaybackPlan } from './playbackPlan'
import styles from './App.module.css'

export type Delivery = 'idle' | 'checking' | 'primary' | 'backup' | 'plan-error' | 'failed'

type Props = {
  startSeconds: number
  captions: boolean
  delivery: Delivery
  onDelivery: (status: Delivery) => void
  onProgress: (seconds: number) => void
}

export function Player({ startSeconds, captions, delivery, onDelivery, onProgress }: Props) {
  const [captionError, setCaptionError] = useState(false)
  const [plan, setPlan] = useState<PlaybackPlan | null>(null)

  useEffect(() => {
    if (delivery !== 'checking') return
    const controller = new AbortController()
    getPlaybackPlan('umbra', controller.signal).then(
      (result) => {
        if (!controller.signal.aborted) setPlan(result)
      },
      () => {
        if (!controller.signal.aborted) onDelivery('plan-error')
      },
    )
    return () => controller.abort()
  }, [delivery, onDelivery])

  function retry() {
    setPlan(null)
    setCaptionError(false)
    onDelivery('checking')
  }

  function selectSource(video: HTMLVideoElement, backup: string) {
    video.currentTime = startSeconds
    onDelivery(video.currentSrc.endsWith(backup) ? 'backup' : 'primary')
  }

  function recordProgress(video: HTMLVideoElement) {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) return
    onProgress(video.ended ? 0 : video.currentTime)
  }

  if (delivery === 'failed' || delivery === 'plan-error') {
    return (
      <section className={styles.viewer} aria-label="Video player">
        <div role="alert">
          <h2>
            {delivery === 'plan-error'
              ? 'Could not load playback options.'
              : 'Neither source could play.'}
          </h2>
          <button className={styles.play} onClick={retry}>
            Try again
          </button>
        </div>
      </section>
    )
  }

  if (!plan)
    return (
      <section className={styles.viewer} role="status">
        Loading playback options…
      </section>
    )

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
        <source src={plan.backup} type="video/mp4" onError={() => onDelivery('failed')} />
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
