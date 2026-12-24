import { Captions, Play, RotateCcw } from 'lucide-react'
import styles from './App.module.css'

const chapters = [
  { name: 'First contact', seconds: 0 },
  { name: 'Totality', seconds: 12 },
  { name: 'The return', seconds: 18 },
]

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remainder = Math.floor(seconds % 60)
  return minutes + ':' + String(remainder).padStart(2, '0')
}

type Props = {
  resumeSeconds: number
  restoreFocus: boolean
  captions: boolean
  onToggleCaptions: () => void
  onPlay: (seconds: number) => void
}

export function TitleScreen({
  resumeSeconds,
  restoreFocus,
  captions,
  onToggleCaptions,
  onPlay,
}: Props) {
  return (
    <>
      <section className={styles.intro}>
        <div className={styles.kicker}>Short film</div>
        <h1>Umbra</h1>
        <div className={styles.meta}>
          24 sec <span>·</span> Silent <b>HD</b>{' '}
          <Captions size={24} aria-label="Closed captions available" />
        </div>
        <p>Watch the Moon eclipse the Sun, from first contact to the return of light.</p>
        <div className={styles.actions}>
          <button
            autoFocus={restoreFocus}
            className={styles.play}
            onClick={() => onPlay(resumeSeconds)}
          >
            <Play size={18} fill="currentColor" />{' '}
            {resumeSeconds ? 'Resume ' + formatTime(resumeSeconds) : 'Play'}
          </button>
          {resumeSeconds > 0 && (
            <button
              className={styles.secondary}
              onClick={() => onPlay(0)}
              aria-label="Play from beginning"
            >
              <RotateCcw size={19} />
            </button>
          )}
          <button className={styles.secondary} aria-pressed={captions} onClick={onToggleCaptions}>
            <Captions size={21} /> {captions ? 'English' : 'Off'}
          </button>
        </div>
      </section>
      <nav className={styles.chapters} aria-label="Chapters">
        {chapters.map(({ name, seconds }) => (
          <button key={seconds} onClick={() => onPlay(seconds)} aria-label={'Play ' + name}>
            <span className={styles.orbit} aria-hidden="true" />
            <span>
              <time>{formatTime(seconds)}</time>
              {name}
            </span>
          </button>
        ))}
      </nav>
    </>
  )
}
