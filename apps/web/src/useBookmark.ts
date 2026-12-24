import { useRef, useState } from 'react'

const readBookmark = (key: string, durationSeconds: number) => {
  try {
    const seconds = Number(localStorage.getItem(key))
    return seconds > 0 && seconds < durationSeconds ? seconds : 0
  } catch {
    return 0
  }
}

export const useBookmark = (key: string, durationSeconds: number) => {
  const [resumeSeconds, setResumeSeconds] = useState(() => readBookmark(key, durationSeconds))
  const latestSeconds = useRef(resumeSeconds)

  const save = (seconds: number) => {
    latestSeconds.current = seconds
    try {
      if (seconds === 0) {
        localStorage.removeItem(key)
      } else {
        localStorage.setItem(key, String(seconds))
      }
    } catch {
      // An in-memory bookmark still works when browser storage is blocked.
    }
  }

  const refresh = () => {
    setResumeSeconds(latestSeconds.current)
  }

  return { resumeSeconds, save, refresh }
}
