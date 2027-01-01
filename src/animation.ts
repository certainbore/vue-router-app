import type { Animator } from './types.js'

export const defaultAnimator: Animator = async ({ entering, leaving, direction, signal }) => {
  if (signal.aborted || typeof entering.animate !== 'function' ||
      (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)) return
  const offset = direction === 'back' ? '-8%' : direction === 'switch' ? '0%' : '8%'
  const options: KeyframeAnimationOptions = { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' }
  const animations = [
    entering.animate([{ opacity: 0, transform: `translateX(${offset})` }, { opacity: 1, transform: 'translateX(0)' }], options),
  ]
  if (leaving && leaving !== entering) {
    animations.push(leaving.animate([{ opacity: 1 }, { opacity: 0 }], options))
  }
  const cancel = () => animations.forEach(animation => animation.cancel())
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await Promise.all(animations.map(animation => animation.finished.catch(() => undefined)))
  } finally {
    signal.removeEventListener('abort', cancel)
    cancel()
  }
}
