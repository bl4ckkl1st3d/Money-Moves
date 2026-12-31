import { useCallback, useSyncExternalStore } from 'react'

// The initial class is set by the inline script in index.html. Keep STORAGE_KEY in sync with it.
const STORAGE_KEY = 'mm-theme'
const listeners = new Set()

const isDark = () => document.documentElement.classList.contains('dark')

const subscribe = (callback) => {
  listeners.add(callback)
  return () => listeners.delete(callback)
}

export function setTheme(theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark')
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {
    // Private mode / storage disabled: the theme still applies for this session.
  }
  listeners.forEach((cb) => cb())
}

/** Returns ['dark' | 'light', toggle] */
export default function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => (isDark() ? 'dark' : 'light'))
  const toggle = useCallback(() => setTheme(isDark() ? 'light' : 'dark'), [])
  return [theme, toggle]
}
