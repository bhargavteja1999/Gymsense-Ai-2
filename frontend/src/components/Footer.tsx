import { BrandMark } from './icons'
import { NAV_LINKS } from './navigation'

/** Every bundled photo and video, by creator. Full list in src/assets/photos/CREDITS.md. */
const CREDITS = [
  { name: 'Tima Miroshnichenko', href: 'https://www.pexels.com/video/man-doing-push-ups-6388436/' },
  { name: 'Giovanni Caprio', href: 'https://www.pexels.com/photo/a-man-working-out-20240046/' },
  { name: 'Krzysztof Biernat', href: 'https://www.pexels.com/photo/man-doing-a-push-up-in-a-gym-15144758/' },
  { name: 'Andrea Piacquadio', href: 'https://www.pexels.com/photo/photo-of-male-gymnast-doing-dumbbell-bicep-curls-3763115/' },
]

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div className="footer-brand">
          <a href="/#top" className="brand" aria-label="GymSense AI, back to top">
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
        <span className="footer-credits">
          Video and photos on{' '}
          <a href="https://www.pexels.com/license/" target="_blank" rel="noreferrer">
            Pexels
          </a>
          {' by '}
          {CREDITS.map((credit, index) => (
            <span key={credit.name}>
              {index > 0 && (index === CREDITS.length - 1 ? ' and ' : ', ')}
              <a href={credit.href} target="_blank" rel="noreferrer">
                {credit.name}
              </a>
            </span>
          ))}
        </span>
      </div>
    </footer>
  )
}
