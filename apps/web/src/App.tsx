import { useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Player, type Delivery } from './Player'
import { PlaybackDetails } from './PlaybackDetails'
import { TitleScreen } from './TitleScreen'
import { useBookmark } from './useBookmark'
import styles from './App.module.css'

export function App() {
  const [startSeconds, setStartSeconds] = useState<number | null>(null)
  const [captions, setCaptions] = useState(true)
  const [delivery, setDelivery] = useState<Delivery>('idle')
  const bookmark = useBookmark('free-flow:umbra:v1:seconds', 24)

  function play(seconds: number) {
    setDelivery('checking')
    setStartSeconds(seconds)
  }

  function returnToTitle() {
    bookmark.refresh()
    setStartSeconds(null)
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        {startSeconds === null ? (
          <Brand />
        ) : (
          <button className={styles.back} onClick={returnToTitle}>
            <ArrowLeft size={21} /> Umbra
          </button>
        )}
        <PlaybackDetails delivery={delivery} />
      </header>

      {startSeconds === null ? (
        <TitleScreen
          resumeSeconds={bookmark.resumeSeconds}
          restoreFocus={delivery !== 'idle'}
          captions={captions}
          onToggleCaptions={() => setCaptions(!captions)}
          onPlay={play}
        />
      ) : (
        <Player
          startSeconds={startSeconds}
          captions={captions}
          delivery={delivery}
          onDelivery={setDelivery}
          onProgress={bookmark.save}
        />
      )}
    </main>
  )
}

function Brand() {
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
