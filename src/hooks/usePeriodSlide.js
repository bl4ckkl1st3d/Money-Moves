import { useEffect, useRef } from 'react'

/**
 * Slide-and-fade whatever matches `selector` inside `ref` whenever `period` changes: in from the
 * right when moving forward in time, from the left when moving back. Uses the Web Animations API
 * (no remount, no state lost) and does nothing for people who prefer reduced motion.
 */
export default function usePeriodSlide(ref, period, selector) {
  const previous = useRef(period)
  useEffect(() => {
    const before = previous.current
    previous.current = period
    if (!ref.current || !before || (before.start === period.start && before.end === period.end)) return
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const dir = period.start > before.start ? 1 : -1
    ref.current.querySelectorAll(selector).forEach((el, i) => {
      el.animate?.(
        [
          { opacity: 0, transform: `translateX(${dir * 24}px)` },
          { opacity: 1, transform: 'translateX(0)' },
        ],
        { duration: 320, delay: Math.min(i, 6) * 40, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)', fill: 'backwards' },
      )
    })
  }, [ref, period, selector])
}
