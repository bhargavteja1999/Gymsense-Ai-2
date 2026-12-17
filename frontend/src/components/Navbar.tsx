import { useEffect, useRef, useState } from 'react'
import { ArrowRightIcon, BrandMark, CloseIcon, MenuIcon, MoonIcon, SunIcon } from './icons'
import { NAV_LINKS, goToSection } from './navigation'
import { linkClick, navigate } from '../router'
import { useTheme } from '../theme'

/** Tracks which page section is in view so the matching nav link can be marked current. */
function useActiveSection(enabled: boolean) {
  const [active, setActive] = useState('/#top')

  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === 'undefined') return
    const ids = NAV_LINKS.map((link) => link.href.slice(2)).filter((id) => id !== 'top')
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
        setActive(best ? `/#${best}` : '/#top')
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] },
    )

    ids.forEach((id) => {
      const el = document.getElementById(id)
      if (el) observer.observe(el)
    })
    return () => observer.disconnect()
  }, [enabled])

  return active
}

/** Must match the breakpoint in styles.css where the inline links collapse into the menu. */
const DESKTOP_NAV = '(min-width: 881px)'

/** Open state of the mobile menu: closes on Escape (returning focus to the toggle) and when the layout widens. */
function useMobileMenu() {
  const [open, setOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpen(false)
      toggleRef.current?.focus()
    }
    const desktop = typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP_NAV) : null
    const onWiden = () => desktop?.matches && setOpen(false)
    document.addEventListener('keydown', onKey)
    desktop?.addEventListener?.('change', onWiden)
    return () => {
      document.removeEventListener('keydown', onKey)
      desktop?.removeEventListener?.('change', onWiden)
    }
  }, [open])

  return { open, setOpen, toggleRef }
}

/** `onHome` is false on a workout page: links then navigate back to the home page section. */
export function Navbar({ onHome }: { onHome: boolean }) {
  const active = useActiveSection(onHome)
  const menu = useMobileMenu()
  const { theme, toggleTheme } = useTheme()
  const close = () => menu.setOpen(false)

  // On the home page the browser scrolls to /#section itself; elsewhere route there first.
  const onLinkClick = (href: string) => (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!onHome) linkClick(href)(event)
    close()
  }

  return (
    <header className={`navbar ${menu.open ? 'is-open' : ''}`}>
      <div className="container">
        <div className="navbar-inner">
          <a href="/#top" className="brand" aria-label="GymSense, back to top" onClick={onLinkClick('/#top')}>
            <BrandMark />
            <span className="brand-name">GymSense</span>
          </a>

          <nav className="nav" id="site-nav" aria-label="Sections">
            <ul className="nav-links">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    aria-current={onHome && active === link.href ? 'location' : undefined}
                    onClick={onLinkClick(link.href)}
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <button
            type="button"
            className="theme-toggle"
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={toggleTheme}
          >
            <span className="theme-toggle-icon" key={theme}>
              {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
            </span>
          </button>

          <button
            type="button"
            className="btn btn-primary btn-sm navbar-cta"
            onClick={() => {
              close()
              if (onHome) goToSection('exercises')
              else navigate('/#exercises')
            }}
          >
            Start workout
            <ArrowRightIcon />
          </button>

          <button
            ref={menu.toggleRef}
            type="button"
            className="nav-toggle"
            aria-expanded={menu.open}
            aria-controls="site-nav"
            aria-label={menu.open ? 'Close menu' : 'Open menu'}
            onClick={() => menu.setOpen((value) => !value)}
          >
            {menu.open ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>
      </div>
    </header>
  )
}
