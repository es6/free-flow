import { z } from 'zod'

// The preview only accepts simple same-origin paths for the generated media.
const videoPath = z.string().regex(/^\/fixture\/[\w-]+\.mp4$/)
export const planSchema = z
  .object({
    primary: videoPath,
    backup: videoPath,
    englishCaptions: z.string().regex(/^\/[\w-]+\.en\.vtt$/),
  })
  .refine((plan) => plan.primary !== plan.backup)

export type PlaybackPlan = z.infer<typeof planSchema>

export async function getPlaybackPlan(title: string, signal: AbortSignal): Promise<PlaybackPlan> {
  const response = await fetch('/api/playback/' + encodeURIComponent(title), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    cache: 'no-store',
  })
  if (!response.ok) {
    throw new Error('Playback plan unavailable')
  }
  return planSchema.parse(await response.json())
}
