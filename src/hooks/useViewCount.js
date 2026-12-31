import { useEffect, useState } from 'react'

/**
 * 0 until `ref`'s element first scrolls into view, then 1 for good. Charts render only once it's
 * 1 (and include it in their `key`), so their draw-in plays the first time you can actually see
 * it instead of finishing off-screen. Scrolling away and back does NOT replay it.
 * Returns [ref callback, seen]; a callback ref so it works for elements that mount later.
 */
export default function useViewCount(threshold = 0.35) {
  const [el, setEl] = useState(null)
  const [seen, setSeen] = useState(() => (typeof IntersectionObserver === 'undefined' ? 1 : 0))
  useEffect(() => {
    if (!el || seen || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setSeen(1)
          io.disconnect()
        }
      },
      { threshold },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [el, seen, threshold])
  return [setEl, seen]
}
