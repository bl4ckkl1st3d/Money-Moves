import { useDeferredValue, useMemo, useState } from 'react'
import { ArrowRight, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import CategoryIcon from '../CategoryIcon.jsx'
import { describeRecord } from '../../lib/records.js'
import { formatSigned, parseISODate } from '../../lib/format.js'

const amountTone = (t) => (t.type === 'expense' ? 'text-down' : t.type === 'income' ? 'text-up' : 'text-foreground')
const dayNet = (list) => list.reduce((s, t) => s + (t.type === 'income' ? t.amount : t.type === 'expense' ? -t.amount : 0), 0)

/**
 * Every record of the dashboard period (already filtered to the selected accounts), grouped by day.
 * Selecting one closes the popup and opens it for editing.
 */
export default function AllRecordsDialog({ open, onOpenChange, records, periodLabel, categoryById, accountById, onOpen, onSeeAll }) {
  const [query, setQuery] = useState('')
  const q = useDeferredValue(query).trim().toLowerCase()

  const days = useMemo(() => {
    const rows = records.map((t) => ({ t, ...describeRecord(t, categoryById, accountById) }))
    const hits = q ? rows.filter((r) => `${r.title} ${r.detail ?? ''} ${r.t.note ?? ''}`.toLowerCase().includes(q)) : rows
    const map = new Map()
    for (const r of hits) {
      if (!map.has(r.t.date)) map.set(r.t.date, [])
      map.get(r.t.date).push(r)
    }
    return [...map]
  }, [records, categoryById, accountById, q])
  const count = days.reduce((s, [, list]) => s + list.length, 0)

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) setQuery('') }}>
      <DialogContent className="flex max-h-[min(48rem,calc(100dvh-4rem))] flex-col gap-4 p-0 sm:max-w-xl">
        <DialogHeader className="px-6 pt-6">
          <DialogTitle className="font-display text-body font-extrabold">All records · {periodLabel}</DialogTitle>
          <DialogDescription>
            {count} record{count === 1 ? '' : 's'}{q ? ' match' : ''}. Select one to edit it.
          </DialogDescription>
        </DialogHeader>

        <div className="relative px-6">
          <Search className="pointer-events-none absolute top-1/2 left-10 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search category, note or account" aria-label="Search these records" className="h-10 pl-10" />
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6">
          {count === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No records match.</p>
          ) : (
            days.map(([date, list]) => {
              const net = dayNet(list.map((r) => r.t))
              return (
                <section key={date} aria-label={date} className="pb-4">
                  <h3 className="sticky top-0 z-10 flex h-8 items-center justify-between border-b bg-background text-label font-extrabold text-muted-foreground uppercase">
                    <span>{parseISODate(date).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                    <span className={`font-mono tabular-nums ${net < 0 ? 'text-down' : net > 0 ? 'text-up' : ''}`}>{net ? formatSigned(net) : ''}</span>
                  </h3>
                  <ul className="divide-y">
                    {list.map(({ t, title, detail }) => (
                      <li key={t.id}>
                        <button
                          type="button"
                          onClick={() => { onOpenChange(false); onOpen(t) }}
                          className="flex min-h-14 w-full items-center gap-4 py-2 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <CategoryIcon record={t} categoryById={categoryById} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{title}</span>
                            {detail && <span className="block truncate text-label tracking-normal text-muted-foreground">{detail}</span>}
                          </span>
                          <span className={`shrink-0 font-mono font-extrabold tabular-nums ${amountTone(t)}`}>{formatSigned(t.amount, t.type)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })
          )}
        </div>

        <div className="flex justify-end border-t px-6 py-4">
          <Button variant="outline" className="h-10" onClick={() => { onOpenChange(false); onSeeAll() }}>
            Open in Records <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
