const retryLimit = 2
const retryWindowMs = 300_000

interface Failure {
  network: boolean
  advanced: boolean
  paused: boolean
  ended: boolean
  reconnecting: boolean
}

export const retryStarts = (history: readonly number[], now: number, failure: Failure) => {
  const { network, advanced, paused, ended, reconnecting } = failure
  if (!network || !advanced || paused || ended || reconnecting) {
    return null
  }
  const recent = history.filter((start) => now - start < retryWindowMs)
  return recent.length < retryLimit ? [...recent, now] : null
}

export const recoveryDeadlineMs = 5000

export const recoveryProgress = (
  now: number,
  retry: { deadline: number; seconds: number },
  playing: boolean,
  played: TimeRanges,
) => {
  if (now >= retry.deadline) {
    return 'expired'
  }
  for (let index = 0; playing && index < played.length; index++) {
    if (
      Math.abs(played.start(index) - retry.seconds) <= 0.1 &&
      played.end(index) > Math.max(played.start(index), retry.seconds)
    ) {
      return 'advanced'
    }
  }
  return 'pending'
}
