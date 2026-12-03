/** True when running as the home-screen app (iOS sets navigator.standalone; others use display-mode). */
export function isStandalone(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean }
  if (nav.standalone === true) return true
  return typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
}
