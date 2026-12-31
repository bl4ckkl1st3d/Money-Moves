import { useEffect, useRef } from 'react'
import { reducedMotion } from '../../lib/motion.js'
// A 240° dial like Wallet's: red (down) on the left, yellow (caution) in the middle, green (up) on the right.
// `value` is 0..1 (0 = red end, 1 = green end).

const SWEEP = 120 // degrees either side of straight up
const R = 64
const C = 80

const point = (deg, r = R) => {
  const rad = (deg * Math.PI) / 180
  return [C + r * Math.sin(rad), C - r * Math.cos(rad)]
}

const arc = (from, to) => {
  const [x1, y1] = point(from)
  const [x2, y2] = point(to)
  return `M ${x1} ${y1} A ${R} ${R} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`
}

const SEGMENTS = [
  { from: -SWEEP, to: -44, className: 'stroke-down' },
  { from: -36, to: 36, className: 'stroke-caution' },
  { from: 44, to: SWEEP, className: 'stroke-up' },
]

/**
 * `animKey` changes (new period / accounts) make the needle "rev": it flies up to the redline,
 * drops back past the value and settles on it, like a car engine. When the new value is lower it
 * just sweeps left to it (dipping slightly past, then settling). The needle is a vertical line
 * rotated around the hub, so the motion is a real rotation.
 */
export default function Gauge({ value, label, animKey, children }) {
  const angle = -SWEEP + Math.max(0, Math.min(1, value)) * SWEEP * 2
  const needle = useRef(null)
  const shownAngle = useRef(-SWEEP) // where the needle was last time (rest position on first paint)

  useEffect(() => {
    const el = needle.current
    const from = shownAngle.current
    shownAngle.current = angle
    if (!el?.animate || reducedMotion()) return
    const rot = (deg) => ({ transform: `rotate(${deg}deg)` })
    const settle = Math.max(-SWEEP, angle - 10) // it dips just below the value, then settles
    if (angle < from) {
      // Going down: sweep straight left, no rev to the redline first.
      el.animate(
        [
          { ...rot(from), easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)' },
          { ...rot(settle), offset: 0.7, easing: 'ease-in-out' },
          rot(angle),
        ],
        { duration: 800 },
      )
      return
    }
    el.animate(
      [
        { ...rot(from), easing: 'cubic-bezier(0.5, 0, 0.9, 0.6)' },
        { ...rot(SWEEP), offset: 0.38, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
        { ...rot(settle), offset: 0.78, easing: 'ease-in-out' },
        rot(angle),
      ],
      { duration: 1100 },
    )
  }, [angle, animKey])

  return (
    <figure className="flex min-w-0 flex-col items-center">
      <svg viewBox="0 0 160 144" className="w-full max-w-40" role="img" aria-label={`${label} gauge`}>
        {SEGMENTS.map((s) => (
          <path key={s.from} d={arc(s.from, s.to)} fill="none" strokeWidth="16" strokeLinecap="round" className={s.className} />
        ))}
        <line
          ref={needle}
          x1={C}
          y1={C}
          x2={C}
          y2={C - (R - 16)}
          strokeWidth="8"
          strokeLinecap="round"
          className="stroke-foreground"
          style={{ transformBox: 'view-box', transformOrigin: `${C}px ${C}px`, transform: `rotate(${angle}deg)` }}
        />
        <circle cx={C} cy={C} r="8" className="fill-foreground" />
      </svg>
      <figcaption className="mt-2 flex min-w-0 max-w-full flex-col items-center gap-1">
        <span className="text-label font-extrabold text-muted-foreground uppercase">{label}</span>
        <span className="max-w-full truncate font-mono text-label tracking-normal font-extrabold tabular-nums sm:text-body">{children}</span>
      </figcaption>
    </figure>
  )
}
