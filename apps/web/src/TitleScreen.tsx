import { Captions, Play, RotateCcw } from 'lucide-react'
import { Button, IconButton } from './ui/Button'
import { Heading } from './ui/Heading'
import styles from './App.module.css'

const chapters = [
  { name: 'First contact', seconds: 0 },
  { name: 'Totality', seconds: 12 },
  { name: 'The return', seconds: 18 },
]

const formatTime = (seconds: number) => {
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

export const TitleScreen = ({
  resumeSeconds,
  restoreFocus,
  captions,
  onToggleCaptions,
  onPlay,
}: Props) => {
  return (
    <>
      <section className={styles.intro}>
        <div className={styles.kicker}>Short film</div>
        <Heading as="h1" variant="display">
          Umbra
        </Heading>
        <div className={styles.meta}>
          24 sec <span>·</span> Silent <b>HD</b>{' '}
          <Captions size={24} aria-label="Closed captions available" />
        </div>
        <p>Watch the Moon eclipse the Sun, from first contact to the return of light.</p>
        <div className={styles.actions}>
          <Button variant="primary" autoFocus={restoreFocus} onClick={() => onPlay(resumeSeconds)}>
            <Play size={18} fill="currentColor" />{' '}
            {resumeSeconds ? 'Resume ' + formatTime(resumeSeconds) : 'Play'}
          </Button>
          {resumeSeconds > 0 && (
            <IconButton
              variant="secondary"
              aria-label="Play from beginning"
              icon={RotateCcw}
              iconSize={19}
              onClick={() => onPlay(0)}
            />
          )}
          <Button variant="secondary" aria-pressed={captions} onClick={onToggleCaptions}>
            <Captions size={21} /> {captions ? 'English' : 'Off'}
          </Button>
        </div>
      </section>
      <nav className={styles.chapters} aria-label="Chapters">
        {chapters.map(({ name, seconds }) => (
          <Button
            key={seconds}
            variant="text"
            onClick={() => onPlay(seconds)}
            aria-label={'Play ' + name}
          >
            <span className={styles.orbit} aria-hidden="true" />
            <span>
              <time>{formatTime(seconds)}</time>
              {name}
            </span>
          </Button>
        ))}
      </nav>
    </>
  )
}
