import { useRef, useState } from 'react'

function readBookmark(key: string, durationSeconds: number) {
  try {
    const seconds = Number(localStorage.getItem(key))
    return seconds > 0 && seconds < durationSeconds ? seconds : 0
  } catch {
    return 0
  }
}

// One mounted title per bookmark. Update its Resume label only when returning to the title.
export function useBookmark(key: string, durationSeconds: number) {
  const [resumeSeconds, setResumeSeconds] = useState(() => readBookmark(key, durationSeconds))
  const latestSeconds = useRef(resumeSeconds)

  function save(seconds: number) {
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

  function refresh() {
    setResumeSeconds(latestSeconds.current)
  }

  return { resumeSeconds, save, refresh }
}
