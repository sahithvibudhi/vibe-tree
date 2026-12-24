/** Stops looping animations while the window is in the background */
export function pauseMotionInBackground(): () => void {
  const sync = () =>
    document.documentElement.classList.toggle('motion-paused', !document.hasFocus());
  window.addEventListener('focus', sync);
  window.addEventListener('blur', sync);
  sync();
  return () => {
    window.removeEventListener('focus', sync);
    window.removeEventListener('blur', sync);
  };
}
