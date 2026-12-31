import { useId } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

/** Dashboard panel: title row, hairline divider, body. Density matches the reference: 24px padding. */
export default function Widget({ title, aside, className = '', children }) {
  const id = useId()
  return (
    <section aria-labelledby={id} className={`flex min-w-0 flex-col rounded-lg border bg-surface p-6 ${className}`}>
      <header className="box-content flex h-8 items-center justify-between gap-4 border-b pb-4">
        <h2 id={id} className="truncate font-display text-body font-extrabold">{title}</h2>
        {aside}
      </header>
      <div data-widget-body className="flex flex-1 flex-col pt-6">{children}</div>
    </section>
  )
}

/** Loading shell with the same footprint as the real widget, so nothing jumps when data lands. */
export function WidgetSkeleton({ title, children }) {
  return (
    <Widget title={title}>
      <div aria-hidden="true" className="flex flex-1 flex-col">{children}</div>
    </Widget>
  )
}

/** Centered "no data" message, as in the reference's Expenses Structure panel. */
export function WidgetEmpty({ children, action }) {
  return (
    <div className="flex min-h-48 flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="max-w-64 text-muted-foreground">{children}</p>
      {action}
    </div>
  )
}

export { Skeleton }
