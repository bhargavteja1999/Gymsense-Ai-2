import { BrandMark } from './icons'
import { NAV_LINKS } from './navigation'

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <a href="#top" className="brand" aria-label="GymSense AI, back to top">
            <BrandMark />
            <span className="brand-name">GymSense</span>
          </a>
          <p>
            <strong>About.</strong> GymSense gives general feedback on technique from your webcam. It is
            not a substitute for advice from a qualified trainer or clinician.
          </p>
        </div>

        <nav className="footer-nav" aria-label="Footer">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>
      </div>

      <div className="container footer-meta">
        <span>© {new Date().getFullYear()} GymSense AI</span>
        <span>
          Photos from{' '}
          <a href="https://www.pexels.com/license/" target="_blank" rel="noreferrer">
            Pexels
          </a>
        </span>
      </div>
    </footer>
  )
}
