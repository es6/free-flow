import { useRef } from 'react'
import { Activity, X } from 'lucide-react'
import type { PlaybackState, Source } from './playbackState'
import { Button, IconButton } from './ui/Button'
import { Heading } from './ui/Heading'
import styles from './App.module.css'

type Delivery = Exclude<PlaybackState['phase'], 'selected'> | Source

const labels: Record<Delivery, string> = {
  idle: 'Waiting for playback',
  resolving: 'Checking sources…',
  starting: 'Checking sources…',
  'plan-error': 'Playback options unavailable',
  primary: 'Primary selected',
  backup: 'Backup selected',
  'source-error': 'Both sources failed',
}

export function PlaybackDetails({ playback }: { playback: PlaybackState }) {
  const details = useRef<HTMLDialogElement>(null)
  const delivery = playback.phase === 'selected' ? playback.source : playback.phase
  return (
    <>
      <Button
        variant="secondary"
        className={styles.details}
        aria-label="Playback details"
        onClick={() => details.current?.showModal()}
      >
        <Activity size={18} /> <span>Playback details</span>
      </Button>

      <dialog ref={details} className={styles.panel} aria-label="Playback details">
        <form method="dialog">
          <IconButton type="submit" aria-label="Close details" icon={X} />
        </form>
        <Heading as="h2" variant="panel">
          Playback details
        </Heading>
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
