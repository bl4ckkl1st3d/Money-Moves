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

export default function Gauge({ value, label, children }) {
  const angle = -SWEEP + Math.max(0, Math.min(1, value)) * SWEEP * 2
  const [nx, ny] = point(angle, R - 16)

  return (
    <figure className="flex min-w-0 flex-col items-center">
      <svg viewBox="0 0 160 144" className="w-full max-w-40" role="img" aria-label={`${label} gauge`}>
        {SEGMENTS.map((s) => (
          <path key={s.from} d={arc(s.from, s.to)} fill="none" strokeWidth="16" strokeLinecap="round" className={s.className} />
        ))}
        <line x1={C} y1={C} x2={nx} y2={ny} strokeWidth="8" strokeLinecap="round" className="stroke-foreground transition-all duration-500" />
        <circle cx={C} cy={C} r="8" className="fill-foreground" />
      </svg>
      <figcaption className="mt-2 flex min-w-0 max-w-full flex-col items-center gap-1">
        <span className="text-label font-extrabold text-muted-foreground uppercase">{label}</span>
        <span className="max-w-full truncate font-mono text-label tracking-normal font-extrabold tabular-nums sm:text-body">{children}</span>
      </figcaption>
    </figure>
  )
}
