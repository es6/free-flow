import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Player } from './Player'
import { PlaybackDetails } from './PlaybackDetails'
import { TitleScreen } from './TitleScreen'
import { useBookmark } from './useBookmark'
import { usePlayback } from './usePlayback'
import { Button } from './ui/Button'
import styles from './App.module.css'

export const App = () => {
  const { playback, startup, buffering, play, retry, back, report } = usePlayback()
  const [captions, setCaptions] = useState(true)
  const bookmark = useBookmark('free-flow:umbra:v1:seconds', 24)

  const returnToTitle = () => {
    bookmark.refresh()
    back()
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        {playback.phase === 'idle' ? (
          <Brand />
        ) : (
          <Button variant="text" className={styles.back} onClick={returnToTitle}>
            <ArrowLeft size={21} /> Umbra
          </Button>
        )}
        <PlaybackDetails playback={playback} startup={startup} buffering={buffering} />
      </header>

      {playback.phase === 'idle' ? (
        <TitleScreen
          resumeSeconds={bookmark.resumeSeconds}
          restoreFocus={playback.restoreFocus}
          captions={captions}
          onToggleCaptions={() => setCaptions(!captions)}
          onPlay={play}
        />
      ) : (
        <Player
          state={playback}
          captions={captions}
          report={report}
          onRetry={retry}
          onBack={returnToTitle}
          onProgress={bookmark.save}
        />
      )}
    </main>
  )
}

const Brand = () => {
  return (
    <div className={styles.brand}>
      <svg
        aria-hidden="true"
        viewBox="0 0 42 36"
        width="43"
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      >
        {[0, 8, 16].map((y) => (
          <path key={y} transform={'translate(0 ' + y + ')'} d="M3 16 C17 16 19 4 33 4 L39 4" />
        ))}
      </svg>
      Free Flow
    </div>
  )
}
