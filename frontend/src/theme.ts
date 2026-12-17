import { useCallback, useEffect, useState } from 'react'

export type Theme = 'light' | 'dark'

/** Must match the key read by the pre-paint script in index.html. */
const STORAGE_KEY = 'gymsense-theme'
const THEME_COLOR: Record<Theme, string> = { dark: '#111116', light: '#f6f5fa' }
const LIGHT_QUERY = '(prefers-color-scheme: light)'

function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

function systemTheme(): Theme {
  return typeof window.matchMedia === 'function' && window.matchMedia(LIGHT_QUERY).matches ? 'light' : 'dark'
}

function currentTheme(): Theme {
  const applied = document.documentElement.dataset.theme
  if (applied === 'light' || applied === 'dark') return applied
  return savedTheme() ?? systemTheme()
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
}

/**
 * The colour theme on <html data-theme>. Starts from the user's saved choice, else the
 * system setting, and follows system changes until the user picks a theme themselves.
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(currentTheme)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(LIGHT_QUERY)
    const onChange = () => {
      if (!savedTheme()) setTheme(query.matches ? 'light' : 'dark')
    }
    query.addEventListener?.('change', onChange)
    return () => query.removeEventListener?.('change', onChange)
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme((value) => {
      const next: Theme = value === 'dark' ? 'light' : 'dark'
      try {
        localStorage.setItem(STORAGE_KEY, next)
      } catch {
        // Storage can be unavailable (private mode); the choice then lasts for this visit only.
      }
      return next
    })
  }, [])

  return { theme, toggleTheme }
}
