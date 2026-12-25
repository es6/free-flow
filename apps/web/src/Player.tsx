import { useLayoutEffect, useRef, useState, type Dispatch } from 'react'
import type { BufferReport } from './buffering'
import type { MediaReport } from './startup'
import { observeStartup } from './observeStartup'
import type { PlaybackPlan } from './playbackPlan'
import { assertNever, type ActivePlayback } from './playbackState'
import { recoveryDeadlineMs, recoveryProgress, retryStarts } from './recovery'
import { Button } from './ui/Button'
import { Heading } from './ui/Heading'
import styles from './App.module.css'

interface SharedPlayerProps {
  captions: boolean
  report: Dispatch<MediaReport>
  onProgress: (seconds: number) => void
}

interface PlayerProps extends SharedPlayerProps {
  state: ActivePlayback
  onRetry: () => void
  onBack: () => void
}

export const Player = ({ state, onRetry, onBack, ...videoProps }: PlayerProps) => {
  switch (state.phase) {
    case 'resolving':
      return (
        <section className={styles.viewer} role="status">
          Loading playback options…
        </section>
      )
    case 'plan-error':
      return <PlaybackError message="Could not load playback options." onAction={onRetry} />
    case 'source-error':
      return <PlaybackError message="Neither source could play." onAction={onRetry} />
    case 'interrupted':
      return (
        <PlaybackError
          message="Playback interrupted"
          actionLabel="Back to title"
          onAction={onBack}
        />
      )
    case 'starting':
    case 'selected':
      return <Video key={state.attempt} {...videoProps} {...state} />
    default:
      return assertNever(state)
  }
}

interface PlaybackErrorProps {
  message: string
  actionLabel?: string
  onAction: () => void
}

const PlaybackError = ({ message, actionLabel = 'Try again', onAction }: PlaybackErrorProps) => {
  return (
    <section className={styles.viewer} aria-label="Video player">
      <div role="alert">
        <Heading as="h2" variant="message">
          {message}
        </Heading>
        <Button variant="primary" onClick={onAction}>
          {actionLabel}
        </Button>
      </div>
    </section>
  )
}

interface VideoProps extends SharedPlayerProps {
  attempt: number
  startSeconds: number
  plan: PlaybackPlan
}

type Recovery = {
  phase: 'loading' | 'resuming'
  deadline: number
  seconds: number
  rate: number
  timer: number
}

const isPlaybackExpectedToAdvance = (video: HTMLVideoElement) =>
  !video.paused && !video.seeking && !video.ended && !video.error

const Video = ({ attempt, startSeconds, plan, captions, report, onProgress }: VideoProps) => {
  const [captionError, setCaptionError] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const element = useRef<HTMLVideoElement>(null)
  const recovery = useRef<Recovery | null>(null)
  const history = useRef<number[]>([])
  const stopObserving = useRef<(() => void) | null>(null)

  useLayoutEffect(() => {
    const video = element.current!
    return () => {
      stopObserving.current?.()
      clearTimeout(recovery.current?.timer)
      recovery.current = null
      // StrictMode replays cleanup while the element is still attached.
      queueMicrotask(() => {
        if (!video.isConnected) {
          video.pause()
          video.querySelectorAll('source').forEach((source) => source.remove())
          video.removeAttribute('src')
          video.load()
        }
      })
    }
  }, [])

  const finishRecovery = () => {
    clearTimeout(recovery.current?.timer)
    recovery.current = null
    setReconnecting(false)
  }
  const interrupt = (atMs: number) => {
    finishRecovery()
    report({ type: 'video-error', attempt, atMs })
  }
  const fail = (video: HTMLVideoElement, atMs: number) => {
    if (video !== element.current || (!video.error && history.current.length > 0)) {
      return
    }
    stopObserving.current?.()
    const now = performance.now()
    const played = video.played
    const starts = retryStarts(history.current, now, {
      network: video.error?.code === MediaError.MEDIA_ERR_NETWORK,
      advanced: played.length > 0 && played.end(0) > played.start(0),
      paused: video.paused,
      ended: video.ended,
      reconnecting: !!recovery.current,
    })
    if (!recovery.current && (video.seeking || played.length)) {
      onProgress(video.ended ? 0 : video.currentTime)
    }
    if (!starts || !stopObserving.current) {
      interrupt(atMs)
      return
    }
    history.current = starts
    report({ type: 'unavailable', attempt })
    report({ type: 'buffer', attempt, event: 'interrupt', atMs })
    const retry: Recovery = {
      phase: 'loading',
      seconds: video.currentTime,
      rate: video.playbackRate,
      deadline: now + recoveryDeadlineMs,
      timer: window.setTimeout(() => {
        if (recovery.current === retry) {
          interrupt(performance.now())
        }
      }, recoveryDeadlineMs),
    }
    recovery.current = retry
    setReconnecting(true)
    video.autoplay = false
    video.src = video.currentSrc
  }

  const selectSource = (video: HTMLVideoElement, backup: string) => {
    const retry = recovery.current
    if (retry?.phase === 'loading') {
      retry.phase = 'resuming'
      video.playbackRate = retry.rate
      video.currentTime = retry.seconds
      void video.play().catch((error) => {
        if (recovery.current !== retry) {
          return
        }
        if (error.name === 'AbortError' && video.paused && !video.error) {
          finishRecovery()
          return
        }
        interrupt(performance.now())
      })
      return
    }
    if (stopObserving.current) {
      return
    }
    video.currentTime = startSeconds
    const source = video.currentSrc.endsWith(backup) ? 'backup' : 'primary'
    report({ type: 'source-selected', attempt, source })
    stopObserving.current = observeStartup(video, attempt, report)
  }

  const reportBuffering = (event: BufferReport['event'], atMs: number) => {
    if (recovery.current) {
      return
    }
    report({ type: 'buffer', attempt, event, atMs })
  }

  const recordProgress = (video: HTMLVideoElement) => {
    if (video.error || video.readyState < HTMLMediaElement.HAVE_METADATA || video.seeking) {
      return
    }
    const retry = recovery.current
    if (video.ended) {
      finishRecovery()
      onProgress(0)
      return
    }
    if (retry?.phase === 'loading') {
      return
    }
    if (retry) {
      const now = performance.now()
      const progress = recoveryProgress(
        now,
        retry,
        isPlaybackExpectedToAdvance(video) && video.currentTime > retry.seconds,
        video.played,
      )
      switch (progress) {
        case 'expired':
          interrupt(now)
          return
        case 'pending':
          return
        case 'advanced':
          finishRecovery()
          report({ type: 'buffer', attempt, event: 'playing', atMs: now })
          break
        default:
          return assertNever(progress)
      }
    }
    onProgress(video.currentTime)
  }

  return (
    <section className={styles.viewer} aria-label="Video player">
      <video
        aria-label="Umbra"
        controls
        ref={element}
        autoPlay
        playsInline
        muted
        onErrorCapture={({ target, currentTarget: video, timeStamp }) => {
          if (target instanceof HTMLTrackElement) {
            setCaptionError(true)
          }
          if (target === video) {
            fail(video, timeStamp)
          }
        }}
        onLoadedMetadata={(event) => selectSource(event.currentTarget, plan.backup)}
        onTimeUpdate={(event) => recordProgress(event.currentTarget)}
        onWaiting={({ currentTarget: video, timeStamp }) => {
          if (isPlaybackExpectedToAdvance(video)) {
            reportBuffering('waiting', timeStamp)
          }
        }}
        onPlaying={({ timeStamp }) => reportBuffering('playing', timeStamp)}
        onPause={({ currentTarget: video, timeStamp }) => {
          if (video.paused && !video.error && recovery.current?.phase === 'resuming') {
            finishRecovery()
          }
          reportBuffering('interrupt', timeStamp)
        }}
        onSeeking={({ currentTarget: video, timeStamp }) => {
          const retry = recovery.current
          if (retry?.phase === 'resuming' && video.seeking) {
            retry.seconds = video.currentTime
            onProgress(retry.seconds)
          }
          reportBuffering('interrupt', timeStamp)
        }}
        onEnded={({ currentTarget: video, timeStamp }) => {
          if (video.ended) {
            finishRecovery()
            reportBuffering('interrupt', timeStamp)
            onProgress(0)
          }
        }}
      >
        <source src={plan.primary} type="video/mp4" />
        <source
          src={plan.backup}
          type="video/mp4"
          onError={() => report({ type: 'source-failed', attempt })}
        />
        <track
          kind="captions"
          label="English"
          srcLang="en"
          src={plan.englishCaptions}
          default={captions}
        />
      </video>
      <div className={styles.messages}>
        {reconnecting && <span role="status">Reconnecting…</span>}
        {captionError && <span role="alert">English captions could not load.</span>}
      </div>
    </section>
  )
}
