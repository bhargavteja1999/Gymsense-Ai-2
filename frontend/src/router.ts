import { useEffect, useState } from 'react'
import type { Exercise } from './types'

/**
 * A minimal path router: `/` is the home page and `/workout/:exercise` is the
 * camera page for one exercise. Uses the History API, so the server must fall
 * back to index.html for unknown paths (infra/nginx/nginx.conf and Vite both do).
 */
export type Route = { name: 'home' } | { name: 'workout'; exercise: Exercise; demo: boolean }

const EXERCISES: readonly Exercise[] = ['squat', 'pushup', 'curl']
const NAVIGATE_EVENT = 'gymsense:navigate'

export function parseRoute(pathname: string, search = ''): Route {
  const match = /^\/workout\/([^/]+)\/?$/.exec(pathname)
  if (match && (EXERCISES as readonly string[]).includes(match[1])) {
    const demo = new URLSearchParams(search).get('mode') === 'demo'
    return { name: 'workout', exercise: match[1] as Exercise, demo }
  }
  return { name: 'home' }
}

export function workoutPath(exercise: Exercise, demo = false) {
  return `/workout/${exercise}${demo ? '?mode=demo' : ''}`
}

/** Goes to `url` (a path, optionally with ?query and #hash) without a page reload. */
export function navigate(url: string) {
  if (url === window.location.pathname + window.location.search + window.location.hash) return
  window.history.pushState(null, '', url)
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
}

/** The current route; re-renders on navigate() and on the browser's back and forward buttons. */
export function useRoute(): Route {
  const read = () => parseRoute(window.location.pathname, window.location.search)
  const [route, setRoute] = useState<Route>(read)

  useEffect(() => {
    const update = () => setRoute(read())
    window.addEventListener('popstate', update)
    window.addEventListener(NAVIGATE_EVENT, update)
    return () => {
      window.removeEventListener('popstate', update)
      window.removeEventListener(NAVIGATE_EVENT, update)
    }
  }, [])

  return route
}

/**
 * Click handler for in-app links: plain left clicks navigate without a reload,
 * modified clicks (new tab, etc.) fall through to the browser.
 */
export function linkClick(url: string, after?: () => void) {
  return (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate(url)
    after?.()
  }
}
