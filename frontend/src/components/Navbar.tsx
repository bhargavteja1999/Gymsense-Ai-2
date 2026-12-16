import { useEffect, useState } from 'react'
import { ArrowRightIcon, BrandMark } from './icons'
import { NAV_LINKS } from './navigation'

/** Tracks which page section is in view so the matching nav link can be marked current. */
function useActiveSection() {
  const [active, setActive] = useState('#top')

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const ids = NAV_LINKS.map((link) => link.href.slice(1)).filter((id) => id !== 'top')
    const visible = new Map<string, number>()

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) visible.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0)
        let best = ''
        let bestRatio = 0
        for (const id of ids) {
          const ratio = visible.get(id) ?? 0
          if (ratio > bestRatio) {
            best = id
            bestRatio = ratio
          }
        }
        setActive(best ? `#${best}` : '#top')
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] },
    )

    ids.forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [])

  return active
}

export function Navbar({ onStartWorkout }: { onStartWorkout: () => void }) {
  const active = useActiveSection()

  return (
    <header className="navbar">
      <div className="container">
        <div className="navbar-inner glass">
          <a href="#top" className="brand" aria-label="GymSense, back to top">
            <BrandMark />
            <span className="brand-name">GymSense</span>
          </a>

          <nav className="nav" aria-label="Sections">
            <ul className="nav-links">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href} aria-current={active === link.href ? 'location' : undefined}>
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <button type="button" className="btn btn-primary btn-sm navbar-cta" onClick={onStartWorkout}>
            Start workout
            <ArrowRightIcon />
          </button>
        </div>
      </div>
    </header>
  )
}
