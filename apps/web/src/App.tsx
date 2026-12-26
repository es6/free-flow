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
          <picture>
            <source media="(max-width: 680px)" srcSet="/brand/hub.svg" />
            <img className={styles.brand} src="/brand/leader.svg" alt="Spool" />
          </picture>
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
