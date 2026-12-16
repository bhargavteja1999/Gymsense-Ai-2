import { BrandMark } from './icons'
import { NAV_LINKS } from './navigation'


export function Navbar({ onStartWorkout }: { onStartWorkout: () => void }) {
  return (
    <header className="navbar glass">
      <div className="container navbar-inner">
        <a href="#top" className="brand" aria-label="GymSense AI, back to top">
          <BrandMark />
          <span className="brand-name">GymSense</span>
          <span className="brand-tag">AI</span>
        </a>

        <nav className="nav" aria-label="Sections">
          <ul className="nav-links">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a href={link.href}>{link.label}</a>
              </li>
            ))}
          </ul>
        </nav>

        <button type="button" className="btn btn-primary btn-sm navbar-cta" onClick={onStartWorkout}>
          Start workout
        </button>
      </div>
    </header>
  )
}
