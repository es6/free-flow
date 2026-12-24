import { useReducer, useState } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Player } from './Player'
import { PlaybackDetails } from './PlaybackDetails'
import { TitleScreen } from './TitleScreen'
import { initialPlayback, playbackReducer } from './playbackState'
import { useBookmark } from './useBookmark'
import styles from './App.module.css'

export function App() {
  const [playback, dispatch] = useReducer(playbackReducer, initialPlayback)
  const [captions, setCaptions] = useState(true)
  const bookmark = useBookmark('free-flow:umbra:v1:seconds', 24)

  function returnToTitle() {
    bookmark.refresh()
    dispatch({ type: 'back' })
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        {playback.phase === 'idle' ? (
          <Brand />
        ) : (
          <button className={styles.back} onClick={returnToTitle}>
            <ArrowLeft size={21} /> Umbra
          </button>
        )}
        <PlaybackDetails playback={playback} />
      </header>

      {playback.phase === 'idle' ? (
        <TitleScreen
          resumeSeconds={bookmark.resumeSeconds}
          restoreFocus={playback.restoreFocus}
          captions={captions}
          onToggleCaptions={() => setCaptions(!captions)}
          onPlay={(startSeconds) => dispatch({ type: 'play', startSeconds })}
        />
      ) : (
        <Player
          key={playback.attempt}
          state={playback}
          captions={captions}
          dispatch={dispatch}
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
