import { useState } from 'react'
import { addMonths, eachWeekOfInterval, endOfMonth, endOfWeek, format, startOfMonth } from 'date-fns'
import { ChevronLeft, ChevronRight, ChevronsUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { makePeriod, periodFor, shiftPeriod, toISO } from '../lib/period.js'
import { parseISODate } from '../lib/format.js'

const cell = (selected, disabled) =>
  `h-10 rounded-md text-body transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
    selected ? 'bg-accent font-semibold text-ink' : disabled ? 'text-subtle' : 'hover:bg-muted'
  }`

function Stepper({ label, onPrev, onNext, nextDisabled }) {
  return (
    <div className="flex h-10 items-center justify-between">
      <Button variant="ghost" size="icon" onClick={onPrev} aria-label="Previous"><ChevronLeft className="size-4" /></Button>
      <span className="font-display font-extrabold" aria-live="polite">{label}</span>
      <Button variant="ghost" size="icon" onClick={onNext} disabled={nextDisabled} aria-label="Next"><ChevronRight className="size-4" /></Button>
    </div>
  )
}

function MonthGrid({ period, onPick, today }) {
  const [year, setYear] = useState(() => parseISODate(period.start).getFullYear())
  return (
    <>
      <Stepper label={year} onPrev={() => setYear(year - 1)} onNext={() => setYear(year + 1)} nextDisabled={year >= today.getFullYear()} />
      <div className="mt-2 grid grid-cols-3 gap-2">
        {Array.from({ length: 12 }, (_, m) => {
          const d = new Date(year, m, 1)
          const future = d > today
          const selected = period.unit === 'month' && period.start === toISO(d)
          return (
            <button key={m} type="button" disabled={future} className={cell(selected, future)} onClick={() => onPick(periodFor('month', d))}>
              {format(d, 'MMM')}
            </button>
          )
        })}
      </div>
    </>
  )
}

function YearGrid({ period, onPick, today }) {
  const [last, setLast] = useState(() => Math.max(parseISODate(period.start).getFullYear(), today.getFullYear()))
  const years = Array.from({ length: 12 }, (_, i) => last - 11 + i)
  return (
    <>
      <Stepper label={`${years[0]} – ${years[11]}`} onPrev={() => setLast(last - 12)} onNext={() => setLast(last + 12)} nextDisabled={last >= today.getFullYear()} />
      <div className="mt-2 grid grid-cols-3 gap-2">
        {years.map((y) => {
          const future = y > today.getFullYear()
          const selected = period.unit === 'year' && period.start.startsWith(String(y))
          return (
            <button key={y} type="button" disabled={future} className={cell(selected, future)} onClick={() => onPick(periodFor('year', new Date(y, 0, 1)))}>
              {y}
            </button>
          )
        })}
      </div>
    </>
  )
}

function WeekList({ period, onPick, today }) {
  const [month, setMonth] = useState(() => startOfMonth(parseISODate(period.start)))
  const weeks = eachWeekOfInterval({ start: month, end: endOfMonth(month) }, { weekStartsOn: 0 })
  return (
    <>
      <Stepper label={format(month, 'MMMM yyyy')} onPrev={() => setMonth(addMonths(month, -1))} onNext={() => setMonth(addMonths(month, 1))} nextDisabled={addMonths(month, 1) > today} />
      <div className="mt-2 flex flex-col gap-2">
        {weeks.map((w) => {
          const future = w > today
          const selected = period.unit === 'week' && period.start === toISO(w)
          return (
            <button key={toISO(w)} type="button" disabled={future} className={`${cell(selected, future)} px-4 text-left font-mono`} onClick={() => onPick(periodFor('week', w))}>
              {format(w, 'MMM d')} – {format(endOfWeek(w, { weekStartsOn: 0 }), 'MMM d')}
            </button>
          )
        })}
      </div>
    </>
  )
}

function CustomRange({ period, onPick }) {
  const [from, setFrom] = useState(period.start)
  const [to, setTo] = useState(period.end)
  const valid = from && to && from <= to
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onPick(makePeriod('custom', from, to))
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="range-from" className="text-label font-extrabold uppercase">From</Label>
          <Input id="range-from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="h-10" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="range-to" className="text-label font-extrabold uppercase">To</Label>
          <Input id="range-to" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="h-10" />
        </div>
      </div>
      <Button type="submit" disabled={!valid} className="h-10 bg-accent text-body font-semibold text-ink hover:bg-accent/90">Apply</Button>
    </form>
  )
}

const TABS = [
  // "range" hides on phones: four 12px tabs leave too little width for it.
  ['custom', <span>Custom<span className="hidden sm:inline"> range</span></span>],
  ['week', 'Weeks'],
  ['month', 'Months'],
  ['year', 'Years'],
]

/** "This month ⇕" with ‹ › arrows. Clicking it opens a calendar to jump to any week, month, year or range. */
export default function PeriodPicker({ period, onChange }) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState(period.unit)
  const today = new Date()
  const pick = (p) => {
    onChange(p)
    setOpen(false)
  }
  const nextStart = shiftPeriod(period, 1).start
  const View = { month: MonthGrid, year: YearGrid, week: WeekList, custom: CustomRange }[tab]

  return (
    <div className="flex items-center justify-center gap-2">
      <Button variant="ghost" size="icon-lg" aria-label="Previous period" onClick={() => onChange(shiftPeriod(period, -1))}>
        <ChevronLeft className="size-6" />
      </Button>
      <Popover
        open={open}
        onOpenChange={(o) => {
          setOpen(o)
          if (o) setTab(period.unit)
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={`Period: ${period.label}. Choose another`}
            className="flex h-10 w-full max-w-64 items-center justify-center gap-4 rounded-md border bg-muted px-4 outline-none hover:bg-muted/80 focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span data-period-label className="truncate">{period.label}</span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-[min(26rem,calc(100vw-2rem))] p-4">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="mb-4 grid h-10 w-full grid-cols-4">
              {TABS.map(([v, l]) => (
                <TabsTrigger key={v} value={v} className="px-1 text-label font-extrabold tracking-normal data-[state=active]:bg-accent data-[state=active]:text-ink">
                  {l}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <View key={tab} period={period} onPick={pick} today={today} />
        </PopoverContent>
      </Popover>
      <Button variant="ghost" size="icon-lg" aria-label="Next period" disabled={nextStart > toISO(today)} onClick={() => onChange(shiftPeriod(period, 1))}>
        <ChevronRight className="size-6" />
      </Button>
    </div>
  )
}
