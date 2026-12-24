import type { FrameReport } from './startup'

export function observeStartup(
  video: HTMLVideoElement,
  attempt: number,
  report: (event: FrameReport) => void,
) {
  const controller = new AbortController()
  const { signal } = controller
  let handle: number | undefined
  let first: VideoFrameCallbackMetadata | undefined

  // selectSource sets currentTime just before observation starts.
  let initialSeek = video.seeking

  function onSeeking() {
    if (initialSeek) {
      initialSeek = false
      return
    }
    unavailable()
  }

  function stop() {
    controller.abort()
    if (handle !== undefined) {
      try {
        video.cancelVideoFrameCallback(handle)
      } catch {
        // A queued callback still checks the signal.
      }
      handle = undefined
    }
  }

  // Pausing, scrubbing or replaying would include the viewer's wait in startup.
  function unavailable() {
    stop()
    report({ type: 'unavailable', attempt })
  }

  function request() {
    try {
      handle = video.requestVideoFrameCallback(frame)
    } catch {
      unavailable()
    }
  }

  function frame(_now: number, metadata: VideoFrameCallbackMetadata) {
    if (signal.aborted) {
      return
    }
    handle = undefined
    if (video.paused || video.seeking) {
      first = undefined
    } else if (
      !Number.isFinite(metadata.presentationTime) ||
      !Number.isFinite(metadata.mediaTime)
    ) {
      unavailable()
      return
    } else if (!first || metadata.mediaTime < first.mediaTime) {
      first = metadata
    } else if (metadata.mediaTime > first.mediaTime) {
      stop()
      report({ type: 'advanced', attempt, presentedAtMs: first.presentationTime })
      return
    }
    request()
  }

  function onSeeked() {
    // Resuming on the final frame can set ended without firing an ended event.
    if (video.ended) {
      unavailable()
    }
  }

  video.addEventListener('seeking', onSeeking, { signal })
  video.addEventListener('seeked', onSeeked, { signal })
  video.addEventListener('pause', unavailable, { signal })
  video.addEventListener('ended', unavailable, { signal })
  request()
  return stop
}
