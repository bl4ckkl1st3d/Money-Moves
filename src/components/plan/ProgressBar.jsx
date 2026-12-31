/**
 * Thin progress bar for budgets and goals.
 * `ratio` 0..n (above 1 the whole bar turns red), `marker` 0..1 draws a "today" line (budget pace),
 * `tone` 'up' | 'down' | 'muted' picks the fill.
 */
export default function ProgressBar({ ratio, marker = null, tone = 'up', label }) {
  const over = ratio > 1
  const fill = over ? 'bg-down' : tone === 'down' ? 'bg-down' : tone === 'muted' ? 'bg-subtle' : 'bg-up'
  return (
    <div className="relative py-1" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(ratio, 1) * 100)}>
      <div className="relative h-2 overflow-hidden rounded-full bg-muted">
        <span className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-700 ease-out ${fill}`} style={{ width: `${Math.min(1, Math.max(0, ratio)) * 100}%` }} />
      </div>
      {marker != null && (
        <span
          className="absolute inset-y-0 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
          style={{ left: `${Math.min(1, Math.max(0, marker)) * 100}%` }}
          title="Where you'd be at an even pace today"
          aria-hidden="true"
        />
      )}
    </div>
  )
}
