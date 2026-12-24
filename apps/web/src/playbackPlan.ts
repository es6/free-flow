export type PlaybackPlan = {
  primary: string
  backup: string
  englishCaptions: string
}

// The preview only accepts simple same-origin paths for the generated media.
function isPlaybackPlan(value: unknown): value is PlaybackPlan {
  if (!value || typeof value !== 'object') return false
  const { primary, backup, englishCaptions } = value as Record<string, unknown>
  const videoPath = /^\/fixture\/[\w-]+\.mp4$/
  return (
    typeof primary === 'string' &&
    videoPath.test(primary) &&
    typeof backup === 'string' &&
    videoPath.test(backup) &&
    primary !== backup &&
    typeof englishCaptions === 'string' &&
    /^\/[\w-]+\.en\.vtt$/.test(englishCaptions)
  )
}

export async function getPlaybackPlan(title: string, signal: AbortSignal): Promise<PlaybackPlan> {
  const response = await fetch('/api/playback/' + encodeURIComponent(title), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Playback plan unavailable')
  const body: unknown = await response.json()
  if (!isPlaybackPlan(body)) throw new Error('Invalid playback plan')
  return body
}
