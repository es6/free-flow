import { useRef } from 'react'
import { Activity, X } from 'lucide-react'
import type { Delivery } from './Player'
import styles from './App.module.css'

const labels: Record<Delivery, string> = {
  idle: 'Waiting for playback',
  checking: 'Checking sources…',
  'plan-error': 'Playback options unavailable',
  primary: 'Primary selected',
  backup: 'Backup selected',
  failed: 'Both sources failed',
}

export function PlaybackDetails({ delivery }: { delivery: Delivery }) {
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
          <dd>{labels[delivery]}</dd>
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
