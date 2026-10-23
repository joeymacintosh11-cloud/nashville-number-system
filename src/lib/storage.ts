import { useEffect, useState } from 'react'

const PREFIX = 'nns:'

function read<T>(key: string, fallback: T, validate?: (v: unknown) => v is T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key)
    if (raw === null) return fallback
    const parsed: unknown = JSON.parse(raw)
    if (validate && !validate(parsed)) return fallback
    return parsed as T
  } catch {
    return fallback
  }
}

/** useState that remembers its value between sessions. Storage failures are ignored. */
export function usePersistentState<T>(key: string, fallback: T, validate?: (v: unknown) => v is T) {
  const [value, setValue] = useState<T>(() => read(key, fallback, validate))
  useEffect(() => {
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify(value))
    } catch {
      /* private mode or storage blocked — settings just won't persist */
    }
  }, [key, value])
  return [value, setValue] as const
}
