/**
 * Home page section links shared by the navbar and the footer. Each starts with `/`
 * so it also works from a workout page, which has no such sections.
 */
export const NAV_LINKS = [
  { href: '/#top', label: 'Home' },
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/#exercises', label: 'Exercises' },
  { href: '/#progress', label: 'Progress' },
]

/**
 * Scrolls to a page section and moves keyboard focus to it, so the next Tab
 * press continues from that section. Honours prefers-reduced-motion.
 * The target section needs tabIndex={-1} to receive focus.
 */
export function goToSection(id: string) {
  const target = document.getElementById(id)
  if (!target) return

  const reduceMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
  target.focus({ preventScroll: true })
}
