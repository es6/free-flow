const retryLimit = 2
const retryWindowMs = 300_000

interface Failure {
  network: boolean
  advanced: boolean
  paused: boolean
  ended: boolean
  reconnecting: boolean
}

export const retryStarts = (retryTimestamps: readonly number[], now: number, failure: Failure) => {
  const { network, advanced, paused, ended, reconnecting } = failure
  if (!network || !advanced || paused || ended || reconnecting) {
    return null
  }
  const recent = retryTimestamps.filter((start) => now - start < retryWindowMs)
  return recent.length < retryLimit ? [...recent, now] : null
}

export const recoveryDeadlineMs = 5000

const seekToleranceMs = 50

export const recoveryProgress = (
  now: number,
  retry: { deadline: number; seconds: number; anchor: number | null },
  playing: boolean,
  currentTime: number,
) => {
  if (now >= retry.deadline) {
    return 'expired'
  }
  const { seconds, anchor } = retry
  if (
    !playing ||
    anchor === null ||
    Math.round(Math.abs(anchor - seconds) * 1000) > seekToleranceMs
  ) {
    return 'pending'
  }
  return currentTime > Math.max(anchor, seconds) ? 'advanced' : 'pending'
}
