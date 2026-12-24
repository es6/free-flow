import { useRef } from 'react'
import { Activity, X } from 'lucide-react'
import { assertNever, type PlaybackState, type Source } from './playbackState'
import styles from './App.module.css'

const sourceLabels: Record<Source, string> = {
  primary: 'Primary selected',
  backup: 'Backup selected',
}

function deliveryLabel(playback: PlaybackState) {
  switch (playback.phase) {
    case 'idle':
      return 'Waiting for playback'
    case 'resolving':
    case 'starting':
      return 'Checking sources…'
    case 'selected':
      return sourceLabels[playback.source]
    case 'plan-error':
      return 'Playback options unavailable'
    case 'source-error':
      return 'Both sources failed'
    default:
      return assertNever(playback)
  }
}

export function PlaybackDetails({ playback }: { playback: PlaybackState }) {
  const details = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button
        className={styles.details}
        aria-label="Playback details"
        onClick={() => details.current?.showModal()}
      >
        <Activity size={18} /> <span>Playback details</span>
      </button>

      <dialog ref={details} className={styles.panel} aria-label="Playback details">
        <form method="dialog">
          <button aria-label="Close details">
            <X />
          </button>
        </form>
        <h2>Playback details</h2>
        <p>
          This local preview deliberately tries a broken source first. The browser can switch to a
          second copy of the same clip.
        </p>
        <dl>
          <dt>Delivery</dt>
          <dd>{deliveryLabel(playback)}</dd>
          <dt>Format</dt>
          <dd>720p · H.264 · 24 fps</dd>
          <dt>Captions</dt>
          <dd>English · WebVTT</dd>
          <dt>Resume point</dt>
          <dd>This browser only</dd>
        </dl>
      </dialog>
    </>
  )
}
