import { useState } from 'react'
import styles from './App.module.css'

export type Delivery = 'idle' | 'checking' | 'primary' | 'backup' | 'failed'

type Props = {
  startSeconds: number
  captions: boolean
  delivery: Delivery
  onDelivery: (status: Delivery) => void
  onProgress: (seconds: number) => void
}

const primary = '/fixture/primary.mp4'
const backup = '/fixture/backup.mp4'

export function Player({ startSeconds, captions, delivery, onDelivery, onProgress }: Props) {
  const [captionError, setCaptionError] = useState(false)

  function retry() {
    setCaptionError(false)
    onDelivery('checking')
  }

  function selectSource(video: HTMLVideoElement) {
    video.currentTime = startSeconds
    onDelivery(video.currentSrc.endsWith(backup) ? 'backup' : 'primary')
  }

  function recordProgress(video: HTMLVideoElement) {
    if (video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) return
    onProgress(video.ended ? 0 : video.currentTime)
  }

  if (delivery === 'failed') {
    return (
      <section className={styles.viewer} aria-label="Video player">
        <div role="alert">
          <h2>Neither source could play.</h2>
          <button className={styles.play} onClick={retry}>
            Try again
          </button>
        </div>
      </section>
    )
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
          if (event.target instanceof HTMLTrackElement) setCaptionError(true)
        }}
        onLoadedMetadata={(event) => selectSource(event.currentTarget)}
        onTimeUpdate={(event) => recordProgress(event.currentTarget)}
        onEnded={() => onProgress(0)}
      >
        <source src={primary} type="video/mp4" />
        <source src={backup} type="video/mp4" onError={() => onDelivery('failed')} />
        <track
          kind="captions"
          label="English"
          srcLang="en"
          src="/umbra.en.vtt"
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
