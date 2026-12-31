import { useRef, useState } from 'react'
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { getDay, getDaysInMonth, getWeek, parseISO, format } from 'date-fns'
import { ArrowDownRight, ArrowUpRight, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Widget, { Skeleton, WidgetEmpty, WidgetSkeleton } from './Widget.jsx'
import Gauge from './Gauge.jsx'
import AllRecordsDialog from './AllRecordsDialog.jsx'
import CategoryIcon from '../CategoryIcon.jsx'
import useViewCount from '../../hooks/useViewCount.js'
import { CHART_ANIMATION, reducedMotion } from '../../lib/motion.js'
import { describeRecord } from '../../lib/records.js'
import { formatBalance, formatCompact, formatCompactMoney, formatDate, formatSigned, parseISODate } from '../../lib/format.js'

const tone = (n) => (n < 0 ? 'text-down' : n > 0 ? 'text-up' : '')

/* ---------------------------------------------------------------- Overview (gauges) */

export function OverviewWidget({ stats, animKey }) {
  const balance = stats.endBalance // balance at the end of the selected period (today for the current one)
  return (
    <Widget title="Overview">
      <div className="grid flex-1 grid-cols-3 items-center gap-4">
        <Gauge value={stats.gauges.balance} label="Balance" animKey={animKey}>
          <span className={tone(balance)}>{formatBalance(balance)}</span>
        </Gauge>
        <Gauge value={stats.gauges.cashFlow} label="Cash flow" animKey={animKey}>
          <span className={tone(stats.cashFlow)}>{formatSigned(stats.cashFlow)}</span>
        </Gauge>
        <Gauge value={stats.gauges.spending} label="Spending" animKey={animKey}>
          <span className={stats.expenses ? 'text-down' : ''}>{formatSigned(-stats.expenses)}</span>
        </Gauge>
      </div>
    </Widget>
  )
}

export function OverviewSkeleton() {
  return (
    <WidgetSkeleton title="Overview">
      <div className="grid flex-1 grid-cols-3 items-center gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex flex-col items-center gap-2">
            <Skeleton className="aspect-square w-full max-w-32 rounded-full" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-6 w-20" />
          </div>
        ))}
      </div>
    </WidgetSkeleton>
  )
}

/* ---------------------------------------------------------------- Balance trend */

function ChangePill({ change }) {
  const Icon = change == null || change === 0 ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight
  const color = change == null || change === 0 ? 'bg-subtle text-surface' : change > 0 ? 'bg-up text-surface' : 'bg-down text-surface'
  const text = change == null ? '—' : `${change > 0 ? '+' : change < 0 ? '\u2212' : ''}${Math.abs(change * 100).toFixed(0)}%`
  return (
    <span className="inline-flex h-8 items-center gap-2 rounded-full bg-muted pr-4 pl-1 font-mono font-extrabold tabular-nums">
      <span className={`flex size-6 items-center justify-center rounded-full ${color}`}>
        <Icon className="size-4" aria-hidden="true" />
      </span>
      {text}
    </span>
  )
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length || payload[0].value == null) return null
  return (
    <div className="rounded-md border bg-surface px-4 py-2 shadow-md">
      <p className="text-label font-extrabold text-muted-foreground uppercase">{label}</p>
      <p className="font-mono font-extrabold tabular-nums">{formatBalance(payload[0].value)}</p>
    </div>
  )
}

const axisTick = { fill: 'var(--muted-foreground)', fontSize: 12, fontFamily: 'var(--font-mono)' }

export function BalanceTrendWidget({ stats, period, animKey }) {
  const [chartRef, seen] = useViewCount()
  return (
    <Widget title="Balance Trend">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-muted-foreground">{period.label}</p>
          <p className={`truncate font-mono text-figure font-extrabold tabular-nums ${stats.endBalance < 0 ? 'text-down' : ''}`}>
            {formatBalance(stats.endBalance)}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <p className="text-label font-extrabold text-muted-foreground uppercase">vs previous period</p>
          <ChangePill change={stats.change} />
        </div>
      </div>
      <div ref={chartRef} className="mt-6 h-48 min-h-48 flex-1" role="img" aria-label={`Balance over ${period.label.toLowerCase()}`}>
        {seen > 0 && (
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart key={`${animKey}|${seen}`} data={stats.trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="balanceFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--foreground)" stopOpacity={0.24} />
                <stop offset="100%" stopColor="var(--foreground)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--border)" />
            <XAxis dataKey="tick" tick={axisTick} tickLine={false} axisLine={false} minTickGap={24} interval="preserveStartEnd" />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={formatCompact} allowDecimals={false} />
            <Tooltip content={<ChartTooltip />} cursor={{ stroke: 'var(--subtle)', strokeDasharray: '4 4' }} />
            <Area
              type="monotone"
              dataKey="balance"
              stroke="var(--foreground)"
              strokeWidth={2}
              fill="url(#balanceFill)"
              connectNulls={false}
              isAnimationActive={!reducedMotion()}
              {...CHART_ANIMATION}
            />
          </AreaChart>
        </ResponsiveContainer>
        )}
      </div>
    </Widget>
  )
}

export function BalanceTrendSkeleton() {
  return (
    <WidgetSkeleton title="Balance Trend">
      <div className="flex justify-between gap-4">
        <div className="flex flex-col gap-2">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-12 w-48" />
        </div>
        <Skeleton className="h-8 w-20 rounded-full" />
      </div>
      <Skeleton className="mt-6 h-48 w-full" />
    </WidgetSkeleton>
  )
}

/* ---------------------------------------------------------------- Expenses structure */

// One hue (red), stepped by opacity: keeps the palette to ink + emerald + red.

export function ExpensesWidget({ stats, onSelect, animKey }) {
  const [chartRef, seen] = useViewCount()
  const top = stats.byCategory.slice(0, 5)
  const rest = stats.byCategory.slice(5).reduce((a, c) => a + c.amount, 0)
  const restIds = stats.byCategory.slice(5).map((c) => c.id)
  const slices = (rest ? [...top, { id: 'rest', category: 'Everything else', color: 'var(--subtle)', amount: rest }] : top).map((s) => ({
    ...s,
    groupIds: s.id === 'rest' ? restIds : [s.id],
  }))
  const total = stats.expenses

  return (
    <Widget title="Expenses Structure">
      {slices.length === 0 ? (
        <WidgetEmpty>There is no spending in the selected time interval.</WidgetEmpty>
      ) : (
        <div className="flex flex-1 flex-wrap items-center gap-6">
          <div ref={chartRef} className="relative mx-auto size-40 shrink-0">
            {seen > 0 && (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart key={`${animKey}|${seen}`}>
                <Pie data={slices} dataKey="amount" nameKey="category" innerRadius={56} outerRadius={80} paddingAngle={2} stroke="none" startAngle={90} endAngle={-270} isAnimationActive={!reducedMotion()} {...CHART_ANIMATION} onClick={(d) => onSelect?.(d.payload ?? d)} className="cursor-pointer">
                  {slices.map((s) => (
                    <Cell key={s.id} fill={s.color} className="cursor-pointer outline-none hover:opacity-80" />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            )}
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-label font-extrabold text-muted-foreground uppercase">Spent</span>
              <span className="font-mono font-extrabold tabular-nums">{formatCompactMoney(total)}</span>
            </div>
          </div>
          <ul className="min-w-48 flex-1">
            {slices.map((s) => (
              <li key={s.id} className="border-b last:border-0">
                <button
                  type="button"
                  onClick={() => onSelect?.(s)}
                  title={`Show ${s.category} records`}
                  className="flex h-10 w-full items-center gap-2 rounded-sm text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                >
                <span className="size-2 shrink-0 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{s.category}</span>
                <span className="w-12 text-right font-mono text-label text-muted-foreground tabular-nums">
                  {Math.round((s.amount / total) * 100)}%
                </span>
                <span className="w-20 text-right font-mono font-extrabold tabular-nums">{formatCompactMoney(s.amount)}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Widget>
  )
}

export function ExpensesSkeleton() {
  return (
    <WidgetSkeleton title="Expenses Structure">
      <div className="flex flex-wrap items-center gap-6">
        <Skeleton className="mx-auto size-40 rounded-full" />
        <div className="flex min-w-48 flex-1 flex-col gap-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-6 w-full" />)}
        </div>
      </div>
    </WidgetSkeleton>
  )
}

/* ---------------------------------------------------------------- Spending calendar */

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

const CARD_W = 240

/** Wallet-style day summary: income, expense, a share bar, then the day's balance. */
function DayCard({ id, iso, totals, style, below }) {
  const income = totals?.income ?? 0
  const expense = totals?.expense ?? 0
  const net = income - expense
  const share = income + expense ? (income / (income + expense)) * 100 : 0
  return (
    <div
      id={id}
      role="tooltip"
      style={{ ...style, width: CARD_W }}
      className={`pointer-events-none absolute z-20 flex flex-col gap-2 rounded-lg border bg-surface p-4 ${below ? '' : '-translate-y-full'}`}
    >
      <p className="text-label font-extrabold text-muted-foreground uppercase">{formatDate(iso)}</p>
      <div className="flex items-center gap-2">
        <span className="size-2 rounded-sm bg-up" aria-hidden="true" />
        <span className="flex-1">Income</span>
        <span className="font-mono font-extrabold text-up tabular-nums">{income ? formatSigned(income) : '—'}</span>
      </div>
      <div className="flex items-center gap-2">
        <span className="size-2 rounded-sm bg-down" aria-hidden="true" />
        <span className="flex-1">Expense</span>
        <span className="font-mono font-extrabold text-down tabular-nums">{expense ? formatSigned(-expense) : '—'}</span>
      </div>
      <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {income + expense > 0 && (
          <>
            <span className="h-full bg-up" style={{ width: `${share}%` }} />
            <span className="h-full flex-1 bg-down" />
          </>
        )}
      </div>
      <div className="flex items-center gap-2 border-t pt-2">
        <span className="flex-1">Balance</span>
        <span className={`font-mono font-extrabold tabular-nums ${net > 0 ? 'text-up' : net < 0 ? 'text-down' : ''}`}>
          {net ? formatSigned(net) : formatBalance(0)}
        </span>
      </div>
    </div>
  )
}

export function SpendingCalendarWidget({ stats, period }) {
  // Show the period's month; for a year, its last month with data so far.
  const monthISO = (period.end < period.todayISO ? period.end : period.todayISO).slice(0, 7)
  const first = parseISO(`${monthISO}-01`)
  const lead = getDay(first)
  const days = getDaysInMonth(first)
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)]
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, w) => cells.slice(w * 7, w * 7 + 7))
  // Shade by each day's net (income − spending): green when more came in, red when more went out.
  // Separate scales, so one big payday doesn't wash out the spending days.
  const nets = Object.values(stats.netByDay)
  const maxIn = Math.max(0, ...nets.filter((n) => n > 0))
  const maxOut = Math.max(0, ...nets.filter((n) => n < 0).map(Math.abs))

  // Hover / focus / tap a day → card with that day's income, expense and balance.
  const wrapRef = useRef(null)
  const [hover, setHover] = useState(null) // { iso, left, top, below }
  const show = (e, iso, row) => {
    const wrap = wrapRef.current.getBoundingClientRect()
    const cell = e.currentTarget.getBoundingClientRect()
    const below = row < 2 // first weeks: open downward so the card isn't cut off at the top
    setHover({
      iso,
      below,
      left: Math.min(Math.max(cell.left - wrap.left + cell.width / 2 - CARD_W / 2, 0), wrap.width - CARD_W),
      top: below ? cell.bottom - wrap.top + 8 : cell.top - wrap.top - 8,
    })
  }

  return (
    <Widget title="Spending calendar">
      <p className="mb-4 font-semibold">{format(first, 'MMMM yyyy')}</p>
      <div ref={wrapRef} className="relative" onMouseLeave={() => setHover(null)}>
      <table className="w-full table-fixed border-separate border-spacing-x-1 border-spacing-y-1">
        <thead>
          <tr>
            <th className="w-8" aria-label="Week" />
            {WEEKDAYS.map((d, i) => (
              <th key={d} scope="col" className={`h-8 text-label ${i === 0 || i === 6 ? 'font-extrabold' : 'font-extralight'}`}>{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => {
            const firstDay = week.find(Boolean)
            return (
              <tr key={w}>
                <th scope="row" className="h-8 text-left font-mono text-label font-extralight text-muted-foreground">
                  {getWeek(parseISO(`${monthISO}-${String(firstDay).padStart(2, '0')}`))}
                </th>
                {Array.from({ length: 7 }, (_, i) => week[i] ?? null).map((day, i) => {
                  if (!day) return <td key={i} />
                  const iso = `${monthISO}-${String(day).padStart(2, '0')}`
                  const net = stats.netByDay[iso] ?? 0
                  const scale = net > 0 ? maxIn : maxOut
                  const level = scale ? Math.abs(net) / scale : 0
                  const future = iso > period.todayISO
                  return (
                    <td
                      key={i}
                      tabIndex={future ? -1 : 0}
                      aria-describedby={hover?.iso === iso ? 'calendar-day-card' : undefined}
                      onMouseEnter={(e) => !future && show(e, iso, w)}
                      onFocus={(e) => !future && show(e, iso, w)}
                      onBlur={() => setHover(null)}
                      onClick={(e) => !future && show(e, iso, w)} // a tap fires hover + focus + click: open, never toggle
                      className={`h-8 cursor-default rounded-sm px-2 text-right outline-none focus-visible:ring-2 focus-visible:ring-ring align-middle font-mono text-label tabular-nums ${
                        i === 0 || i === 6 ? 'font-extrabold' : 'font-extralight'
                      } ${future ? 'text-subtle' : ''} ${level > 0.45 ? 'text-primary-foreground' : ''} ${
                        iso === period.todayISO ? 'ring-2 ring-foreground ring-inset' : ''
                      }`}
                      style={{
                        backgroundColor: net
                          ? `color-mix(in oklab, var(${net > 0 ? '--up' : '--down'}) ${Math.round(16 + level * 64)}%, var(--muted))`
                          : 'var(--muted)',
                      }}
                    >
                      <span className="sr-only">{net ? `${formatSigned(net)} on ` : ''}</span>
                      {day}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      {hover && <DayCard id="calendar-day-card" iso={hover.iso} totals={stats.dayTotals[hover.iso]} style={{ left: hover.left, top: hover.top }} below={hover.below} />}
      </div>
    </Widget>
  )
}

export function SpendingCalendarSkeleton() {
  return (
    <WidgetSkeleton title="Spending calendar">
      <Skeleton className="mb-4 h-6 w-32" />
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 35 }, (_, i) => <Skeleton key={i} className="h-8" />)}
      </div>
    </WidgetSkeleton>
  )
}

/* ---------------------------------------------------------------- Last records */

const SHOWN = 8

const amountTone = (t) => (t.type === 'expense' ? 'text-down' : t.type === 'income' ? 'text-up' : 'text-foreground')

export function RecordsWidget({ stats, periodLabel, onRecord, onOpen, onSeeAll, categoryById, accountById, hasAnyAccountData }) {
  const rows = stats.recent.slice(0, SHOWN)
  const more = stats.recent.length - rows.length
  const [allOpen, setAllOpen] = useState(false)

  return (
    <Widget
      title="Last records"
      aside={
        more > 0 && (
          <button
            type="button"
            onClick={() => setAllOpen(true)}
            aria-haspopup="dialog"
            className="rounded-md text-label font-extrabold text-up uppercase outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            +{more} more
          </button>
        )
      }
    >
      <AllRecordsDialog
        open={allOpen}
        onOpenChange={setAllOpen}
        records={stats.recent}
        periodLabel={periodLabel}
        categoryById={categoryById}
        accountById={accountById}
        onOpen={onOpen}
        onSeeAll={onSeeAll}
      />
      {rows.length === 0 ? (
        <WidgetEmpty
          action={
            <Button onClick={() => onRecord()} className="h-10 bg-accent px-4 text-body font-semibold text-ink hover:bg-accent/90">
              <Plus className="size-4" /> Record
            </Button>
          }
        >
          {hasAnyAccountData ? 'No records in this period.' : 'No records yet. Add your first income or expense.'}
        </WidgetEmpty>
      ) : (
        <table className="w-full table-fixed">
          <caption className="sr-only">Most recent records in this period. Select one to edit it.</caption>
          <colgroup>
            <col className="w-12" />
            <col />
            <col className="w-28" />
          </colgroup>
          <thead className="sr-only">
            <tr><th scope="col">Category</th><th scope="col">Record</th><th scope="col">Amount</th></tr>
          </thead>
          <tbody>
            {rows.map((t) => {
              const { title, detail } = describeRecord(t, categoryById, accountById)
              return (
                <tr key={t.id} className="h-14 border-b last:border-0 hover:bg-muted">
                  <td>
                    <CategoryIcon record={t} categoryById={categoryById} size="size-8" />
                  </td>
                  <td className="pr-4">
                    <button
                      type="button"
                      onClick={() => onOpen(t)}
                      title={detail ? `${title} · ${detail}` : title}
                      className="flex h-14 w-full min-w-0 flex-col justify-center text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span className="w-full truncate font-semibold">{title}</span>
                      <span className="w-full truncate text-label tracking-normal text-muted-foreground">
                        <span className="font-mono tabular-nums">{format(parseISODate(t.date), 'MMM d')}</span>
                        {detail && <> · {detail}</>}
                      </span>
                    </button>
                  </td>
                  <td className={`text-right font-mono font-extrabold tabular-nums ${amountTone(t)}`}>
                    {formatSigned(t.amount, t.type)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </Widget>
  )
}

export function RecordsSkeleton() {
  return (
    <WidgetSkeleton title="Last records">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex h-10 items-center gap-4 border-b last:border-0">
          <Skeleton className="h-4 w-12" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </WidgetSkeleton>
  )
}
