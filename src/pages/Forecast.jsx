import { useMemo } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { format } from 'date-fns'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import Widget, { Skeleton, WidgetEmpty, WidgetSkeleton } from '../components/dashboard/Widget.jsx'
import useData from '../hooks/useData.js'
import usePeriodTransactions from '../hooks/usePeriodTransactions.js'
import useAccountSelection from '../hooks/useAccountSelection.js'
import { AHEAD_MONTHS, buildForecast, forecastStart } from '../lib/forecast.js'
import { formatBalance, formatCompact, formatCompactMoney, formatSigned, parseISODate } from '../lib/format.js'

const axisTick = { fill: 'var(--muted-foreground)', fontSize: 12, fontFamily: 'var(--font-mono)' }
const tone = (n) => (n < 0 ? 'text-down' : n > 0 ? 'text-up' : '')

/* ------------------------------------------------------------------ accounts */

function AccountChips({ accounts, selected, onToggle, onSelectAll }) {
  if (accounts.length < 2) return null
  const allOn = accounts.every((a) => selected.has(a.id))
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Accounts in this forecast">
      {accounts.map((a) => {
        const on = selected.has(a.id)
        return (
          <button
            key={a.id}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(a.id)}
            className={`h-8 rounded-full border-2 px-4 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring ${on ? 'border-accent bg-accent text-ink' : 'border-border text-muted-foreground hover:bg-muted'}`}
          >
            {a.name}
          </button>
        )
      })}
      <button type="button" onClick={onSelectAll} className="ml-2 text-label font-extrabold text-up uppercase hover:underline">
        {allOn ? 'Only first' : 'Select all'}
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ projected balance */

function ForecastTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  const value = row.actual ?? row.projected
  return (
    <div className="rounded-md border bg-surface px-4 py-2">
      <p className="text-label font-extrabold text-muted-foreground uppercase">
        {label} · {row.actual != null ? 'actual' : 'projected'}
      </p>
      <p className={`font-mono font-extrabold tabular-nums ${value < 0 ? 'text-down' : ''}`}>{formatBalance(value)}</p>
    </div>
  )
}

function ProjectionWidget({ f }) {
  const end = f.final.projected
  return (
    <Widget title="Projected balance" className="xl:col-span-2">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-muted-foreground">By the end of {f.final.label}</p>
          <p className={`truncate font-mono text-figure font-extrabold tabular-nums ${end < 0 ? 'text-down' : ''}`}>{formatBalance(end)}</p>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-right">
          <dt className="text-left text-muted-foreground">Typical income</dt>
          <dd className="font-mono font-extrabold text-up tabular-nums">{formatSigned(f.avgIncome)}/mo</dd>
          <dt className="text-left text-muted-foreground">Typical spending</dt>
          <dd className="font-mono font-extrabold text-down tabular-nums">{formatSigned(-f.avgExpense)}/mo</dd>
          {f.avgTransfers !== 0 && (
            <>
              <dt className="text-left text-muted-foreground">{f.avgTransfers < 0 ? 'Moved to other accounts' : 'Moved in from other accounts'}</dt>
              <dd className={`font-mono font-extrabold tabular-nums ${tone(f.avgTransfers)}`}>{formatSigned(f.avgTransfers)}/mo</dd>
            </>
          )}
          <dt className="border-t pt-1 text-left font-semibold">Net per month</dt>
          <dd className={`border-t pt-1 font-mono font-extrabold tabular-nums ${tone(f.monthlyNet)}`}>{formatSigned(f.monthlyNet)}</dd>
        </dl>
      </div>

      <div className="mt-6 h-64" role="img" aria-label={`Balance for the last ${f.basis.months} months and projected ${AHEAD_MONTHS} months ahead`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={f.points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--foreground)" stopOpacity={0.24} />
                <stop offset="100%" stopColor="var(--foreground)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--border)" />
            <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={12} />
            <YAxis tick={axisTick} tickLine={false} axisLine={false} width={48} tickFormatter={formatCompact} allowDecimals={false} />
            <Tooltip content={<ForecastTooltip />} cursor={{ stroke: 'var(--subtle)', strokeDasharray: '4 4' }} />
            <Area type="monotone" dataKey="actual" stroke="var(--foreground)" strokeWidth={2} fill="url(#forecastFill)" connectNulls={false} isAnimationActive={false} />
            <Line
              type="monotone"
              dataKey="projected"
              stroke="var(--up)"
              strokeWidth={2}
              strokeDasharray="6 6"
              dot={{ r: 4, fill: 'var(--up)', strokeWidth: 0 }}
              connectNulls={false}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-label tracking-normal text-muted-foreground">
        <span className="flex items-center gap-2"><span className="h-0.5 w-6 bg-foreground" aria-hidden="true" /> Actual (month ends)</span>
        <span className="flex items-center gap-2"><span className="h-0.5 w-6 border-t-2 border-dashed border-up" aria-hidden="true" /> Projected</span>
        <span>
          Based on your average for {format(parseISODate(f.basis.from), 'MMM')}–{format(parseISODate(f.basis.to), 'MMM yyyy')} ({f.basis.months}{' '}
          month{f.basis.months === 1 ? '' : 's'}).
        </span>
      </p>
    </Widget>
  )
}

/* ------------------------------------------------------------------ this month */

// Bar against a typical month. The typical amount sits at 2/3 of the width (scale tops out at 150%),
// drawn as a tall marker. Up to it the bar is `color`; anything past it is red and striped.
const METER_MAX = 1.5
const LINE_AT = (1 / METER_MAX) * 100

function Meter({ value, typical, color }) {
  if (!typical) {
    return (
      <div className="relative h-3 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {value > 0 && <span className="absolute inset-0 rounded-full" style={{ backgroundColor: color }} />}
      </div>
    )
  }
  const ratio = value / typical
  const under = Math.min(ratio, 1) * LINE_AT
  const over = ratio > 1 ? (Math.min(ratio, METER_MAX) - 1) * LINE_AT : 0
  return (
    <div className="relative py-1" aria-hidden="true">
      <div className="relative h-3 overflow-hidden rounded-full bg-muted">
        <span className="absolute inset-y-0 left-0" style={{ width: `${under}%`, backgroundColor: color }} />
        {over > 0 && (
          <span
            className="absolute inset-y-0"
            style={{
              left: `${LINE_AT}%`,
              width: `${over}%`,
              background: 'repeating-linear-gradient(135deg, var(--down) 0 6px, color-mix(in oklab, var(--down) 60%, transparent) 6px 12px)',
            }}
          />
        )}
      </div>
      {/* the "typical" line: taller than the bar so it reads even when the bar is full */}
      <span className="absolute inset-y-0 w-1 -translate-x-1/2 rounded-full bg-foreground" style={{ left: `${LINE_AT}%` }} />
    </div>
  )
}

/** "Over by ₱10.7K (7.6× typical)" / "₱600 left before typical" / "Right at typical". */
function MeterStatus({ value, typical }) {
  if (!typical) return <p className="text-label tracking-normal text-muted-foreground">No spending here in a typical month</p>
  const diff = value - typical
  if (diff > 0) {
    const ratio = value / typical
    return (
      <p className="flex items-center gap-1 text-label font-extrabold tracking-normal text-down">
        <TriangleAlert className="size-3" aria-hidden="true" />
        Over by {formatCompactMoney(diff)} ({ratio >= 2 ? `${ratio.toFixed(1)}× typical` : `+${Math.round((ratio - 1) * 100)}%`})
      </p>
    )
  }
  if (diff === 0) return <p className="text-label font-extrabold tracking-normal text-foreground">Right at typical</p>
  return (
    <p className="flex items-center gap-1 text-label font-extrabold tracking-normal text-up">
      <CircleCheck className="size-3" aria-hidden="true" />
      {formatCompactMoney(-diff)} left before typical
    </p>
  )
}

function ThisMonthWidget({ f }) {
  const m = f.month
  const vs = f.avgExpense ? (m.expectedSpend - f.avgExpense) / f.avgExpense : null
  return (
    <Widget title={`${m.label} vs a normal month`} aside={<span className="text-label font-extrabold text-muted-foreground uppercase">{m.daysLeft === 0 ? 'Last day' : `${m.daysLeft} day${m.daysLeft === 1 ? '' : 's'} left`}</span>}>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-4">
            <span>Spent so far</span>
            <span className="font-mono font-extrabold text-down tabular-nums">{formatSigned(-m.spentSoFar)}</span>
          </div>
          <Meter value={m.spentSoFar} typical={f.avgExpense} color="var(--up)" />
          <MeterStatus value={m.spentSoFar} typical={f.avgExpense} />
          <p className="text-muted-foreground">
            On track to spend <span className="font-mono font-extrabold text-foreground tabular-nums">{formatBalance(m.expectedSpend)}</span>
            {vs != null && (
              <>
                {', '}
                <span className={`font-extrabold ${vs > 0 ? 'text-down' : 'text-up'}`}>
                  {Math.abs(Math.round(vs * 100))}% {vs > 0 ? 'more' : 'less'}
                </span>{' '}
                than a normal month ({formatBalance(f.avgExpense)})
              </>
            )}
            .
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-4">
            <span>Income so far</span>
            <span className="font-mono font-extrabold text-up tabular-nums">{formatSigned(m.incomeSoFar)}</span>
          </div>
          <div className="relative h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
            <span className="absolute inset-y-0 left-0 bg-up" style={{ width: `${f.avgIncome ? Math.min(m.incomeSoFar / f.avgIncome, 1) * 100 : m.incomeSoFar ? 100 : 0}%` }} />
          </div>
          <p className="text-muted-foreground">
            A normal month brings in <span className="font-mono font-extrabold text-foreground tabular-nums">{formatBalance(f.avgIncome)}</span>.
          </p>
        </div>

        <div className="flex items-baseline justify-between gap-4 border-t pt-4">
          <span className="font-semibold">Expected balance on {m.label} {m.dim}</span>
          <span className={`font-mono font-extrabold tabular-nums ${m.monthEnd < 0 ? 'text-down' : ''}`}>{formatBalance(m.monthEnd)}</span>
        </div>
      </div>
    </Widget>
  )
}

function CategoriesWidget({ f }) {
  const rows = f.categories.slice(0, 8)
  const overCount = rows.filter((c) => c.typical && c.soFar > c.typical).length
  return (
    <Widget
      title="Spending by category"
      aside={
        <span className={`text-label font-extrabold uppercase ${overCount ? 'text-down' : 'text-up'}`}>
          {overCount ? `${overCount} over typical` : 'All within typical'}
        </span>
      }
    >
      {rows.length === 0 ? (
        <WidgetEmpty>No spending in the months this is based on.</WidgetEmpty>
      ) : (
        <ul className="flex flex-col gap-6">
          {rows.map((c) => {
            const isOver = c.typical > 0 && c.soFar > c.typical
            return (
              <li key={c.id} className="flex flex-col gap-1">
                <div className="flex items-baseline gap-2">
                  <span className="size-2 shrink-0 self-center rounded-full" style={{ backgroundColor: c.color }} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{c.name}</span>
                  <span className={`font-mono font-extrabold tabular-nums ${isOver ? 'text-down' : ''}`}>{formatCompactMoney(c.soFar)}</span>
                  <span className="font-mono text-label text-muted-foreground tabular-nums">
                    {c.typical ? `of ${formatCompactMoney(c.typical)}` : 'new'}
                  </span>
                </div>
                <Meter value={c.soFar} typical={c.typical} color={c.color} />
                <MeterStatus value={c.soFar} typical={c.typical} />
              </li>
            )
          })}
        </ul>
      )}
    </Widget>
  )
}

/* ------------------------------------------------------------------ page */

export default function Forecast() {
  const data = useData()
  const accounts = useMemo(() => data.accounts.filter((a) => !a.archived), [data.accounts])
  const { selected, toggle, selectAll } = useAccountSelection(accounts)
  const balance = accounts.reduce((sum, a) => (selected.has(a.id) ? sum + a.balance : sum), 0)

  const { transactions, loading, error } = usePeriodTransactions(forecastStart())
  const f = useMemo(
    () => buildForecast(transactions, { balance, accountIds: selected, categoryById: data.categoryById }),
    [transactions, balance, selected, data.categoryById],
  )

  if (data.status === 'error' || error) {
    return (
      <div role="alert" className="flex items-center gap-4 rounded-lg border border-down bg-surface p-6">
        <TriangleAlert className="size-6 shrink-0 text-down" aria-hidden="true" />
        <p>Couldn&apos;t load your records for the forecast. Try reloading the page.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <AccountChips accounts={accounts} selected={selected} onToggle={toggle} onSelectAll={selectAll} />
      {data.status === 'loading' || loading ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2" aria-busy="true" aria-label="Loading forecast">
          <WidgetSkeleton title="Projected balance"><Skeleton className="h-64 w-full" /></WidgetSkeleton>
          <WidgetSkeleton title="This month"><Skeleton className="h-48 w-full" /></WidgetSkeleton>
          <WidgetSkeleton title="Spending by category"><Skeleton className="h-48 w-full" /></WidgetSkeleton>
        </div>
      ) : !f ? (
        <Widget title="Forecast">
          <WidgetEmpty>
            A forecast needs at least one full month of records. Import your history from Imports, or check back next month.
          </WidgetEmpty>
        </Widget>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <ProjectionWidget f={f} />
          <ThisMonthWidget f={f} />
          <CategoriesWidget f={f} />
        </div>
      )}
    </div>
  )
}
