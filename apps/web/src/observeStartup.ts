import type { FrameReport } from './startup'

export const observeStartup = (
  video: HTMLVideoElement,
  attempt: number,
  report: (event: FrameReport) => void,
) => {
  const controller = new AbortController()
  const { signal } = controller
  let handle: number | undefined
  let firstPlayingFrame: VideoFrameCallbackMetadata | undefined
  let expectingInitialSeek = video.seeking

  const stop = () => {
    controller.abort()
    if (handle !== undefined) {
      video.cancelVideoFrameCallback(handle)
      handle = undefined
    }
  }

  const unavailable = () => {
    stop()
    report({ type: 'unavailable', attempt })
  }

  const requestNextFrame = () => {
    try {
      handle = video.requestVideoFrameCallback(onFrame)
    } catch {
      unavailable()
    }
  }

  const onFrame: VideoFrameRequestCallback = (_now, metadata) => {
    if (signal.aborted) {
      return
    }
    handle = undefined
    if (video.paused || video.seeking) {
      firstPlayingFrame = undefined
      requestNextFrame()
      return
    }

    if (firstPlayingFrame && metadata.mediaTime > firstPlayingFrame.mediaTime) {
      stop()
      report({ type: 'advanced', attempt, presentedAtMs: firstPlayingFrame.presentationTime })
      return
    }

    if (!firstPlayingFrame || metadata.mediaTime < firstPlayingFrame.mediaTime) {
      firstPlayingFrame = metadata
    }
    requestNextFrame()
  }

  const onSeeking = () => {
    if (expectingInitialSeek) {
      expectingInitialSeek = false
      return
    }
    unavailable()
  }

  // A final-frame resume can set ended after seeked without firing an ended event.
  const invalidateStartupIfEnded = () => {
    if (video.ended) {
      unavailable()
    }
  }

  const onSeeked = () => {
    expectingInitialSeek = false
    invalidateStartupIfEnded()
  }

  video.addEventListener('seeking', onSeeking, { signal })
  video.addEventListener('seeked', onSeeked, { signal })
  video.addEventListener('playing', invalidateStartupIfEnded, { signal })
  video.addEventListener('timeupdate', invalidateStartupIfEnded, { signal })
  video.addEventListener('pause', unavailable, { signal })
  video.addEventListener('ended', unavailable, { signal })
  requestNextFrame()
  return stop
}
