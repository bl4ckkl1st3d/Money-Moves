import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import Widget, { Skeleton, WidgetEmpty } from './Widget.jsx'
import useData from '../../hooks/useData.js'
import usePeriodTransactions from '../../hooks/usePeriodTransactions.js'
import useViewCount from '../../hooks/useViewCount.js'
import { NATURE_RANGES, natureStats, rangeMonths } from '../../lib/nature.js'
import { formatBalance, formatCompact, todayISO } from '../../lib/format.js'
import { CHART_ANIMATION, reducedMotion } from '../../lib/motion.js'

const SERIES = [
  { key: 'must', label: 'Must', color: 'var(--down)' },
  { key: 'need', label: 'Need', color: 'var(--caution)' },
  { key: 'want', label: 'Want', color: 'var(--up)' },
]
const TABS = [['all', 'All'], ...SERIES.map((s) => [s.key, s.label])]
const RANGE_KEY = 'mm-nature-range'
const TOP_ROWS = 8
const axisTick = { fill: 'var(--muted-foreground)', fontSize: 12, fontFamily: 'var(--font-mono)' }

function NatureTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const row = payload[0].payload
  return (
    <div className="flex flex-col gap-1 rounded-md border bg-surface px-4 py-2">
      <p className="text-label font-extrabold text-muted-foreground uppercase">{row.label}</p>
      {SERIES.map((s) => (
        <p key={s.key} className="flex items-center gap-2">
          <span className="size-2 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden="true" />
          <span className="flex-1">{s.label}</span>
          <span className="font-mono font-extrabold tabular-nums">{formatBalance(row[s.key])}</span>
        </p>
      ))}
    </div>
  )
}

/**
 * Wallet's "The Nature of Spending": expenses split into Must / Need / Want per month, with the top
 * categories below. Has its own range (rolling 3/6/12 months or this year), independent of the
 * dashboard period, and follows the dashboard's account selection.
 */
export default function NatureWidget({ accountIds, allAccounts, animKey }) {
  const [chartRef, seen] = useViewCount()
  const { categoryById } = useData()
  const navigate = useNavigate()
  const [range, setRange] = useState(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem(RANGE_KEY) : null
    return NATURE_RANGES[saved] ? saved : '6m'
  })
  const [only, setOnly] = useState('all')
  const [showAll, setShowAll] = useState(false)

  const months = useMemo(() => rangeMonths(range), [range])
  const { transactions, loading } = usePeriodTransactions(months[0].start)
  const stats = useMemo(
    () => natureStats(transactions, { months, accountIds, categoryById, only }),
    [transactions, months, accountIds, categoryById, only],
  )

  const pickRange = (key) => {
    setRange(key)
    try {
      localStorage.setItem(RANGE_KEY, key)
    } catch {
      /* not remembered */
    }
  }

  const openCategory = (row) => {
    if (row.id === 'unknown') return
    navigate('/records', {
      state: {
        period: { unit: 'custom', start: months[0].start, end: todayISO() },
        filters: { type: 'expense', categoryIds: [row.id], accountIds: allAccounts ? [] : [...accountIds] },
      },
    })
  }

  const rows = showAll ? stats.top : stats.top.slice(0, TOP_ROWS)
  const max = stats.top[0]?.amount ?? 0
  const series = only === 'all' ? SERIES : SERIES.filter((s) => s.key === only)

  return (
    <Widget
      title="Nature of Spending"
      aside={
        <Select value={range} onValueChange={pickRange}>
          <SelectTrigger aria-label="Range" size="sm" className="h-8 w-auto shrink-0 gap-2 text-label font-extrabold uppercase">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            {Object.entries(NATURE_RANGES).map(([k, r]) => (
              <SelectItem key={k} value={k} className="h-10 text-body">{r.short}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      }
    >
      <p className="text-label font-extrabold text-muted-foreground uppercase">{NATURE_RANGES[range].label}</p>
      {loading ? (
        <Skeleton className="mt-2 h-12 w-48" />
      ) : (
        <p className="truncate font-mono text-figure font-extrabold tabular-nums">{formatBalance(stats.total)}</p>
      )}

      <div className="mt-4 grid grid-cols-4 overflow-hidden rounded-md border-2 border-accent" role="group" aria-label="Show">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={only === k}
            onClick={() => {
              setOnly(k)
              setShowAll(false)
            }}
            className={`h-10 border-l-2 border-accent font-semibold outline-none first:border-l-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${
              only === k ? 'bg-accent text-ink' : 'text-up hover:bg-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <Skeleton className="mt-6 h-56 w-full" />
      ) : stats.total === 0 && only === 'all' ? (
        <WidgetEmpty>No spending in this range.</WidgetEmpty>
      ) : (
        <>
          <div ref={chartRef} className="mt-6 h-56" role="img" aria-label={`Spending per month by nature, ${NATURE_RANGES[range].label.toLowerCase()}`}>
            {seen > 0 && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart key={`${range}|${only}|${[...accountIds].sort().join()}|${animKey}|${seen}`} data={stats.byMonth} margin={{ top: 8, right: 0, bottom: 0, left: 0 }} barCategoryGap="16%">
                <CartesianGrid vertical={false} strokeDasharray="4 4" stroke="var(--border)" />
                <XAxis dataKey="short" tick={axisTick} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={8} />
                <YAxis tick={axisTick} tickLine={false} axisLine={false} width={40} tickFormatter={formatCompact} allowDecimals={false} />
                <Tooltip content={<NatureTooltip />} cursor={{ fill: 'var(--muted)', opacity: 0.6 }} />
                {series.map((s, i) => (
                  <Bar
                    key={s.key}
                    dataKey={s.key}
                    stackId="nature"
                    fill={s.color}
                    isAnimationActive={!reducedMotion()}
                    {...CHART_ANIMATION}
                    background={i === 0 ? { fill: 'var(--muted)' } : undefined}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
            )}
          </div>
          <p className="mt-2 flex gap-4 text-label tracking-normal text-muted-foreground">
            {SERIES.map((s) => (
              <span key={s.key} className={`flex items-center gap-2 ${only !== 'all' && only !== s.key ? 'opacity-40' : ''}`}>
                <span className="size-2 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden="true" /> {s.label}
              </span>
            ))}
          </p>

          <h3 className="mt-6 mb-2 text-label font-extrabold text-muted-foreground uppercase">Top categories</h3>
          {rows.length === 0 ? (
            <p className="text-muted-foreground">Nothing marked {only} in this range.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rows.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => openCategory(c)}
                    title={`Show ${c.name} records`}
                    className="flex w-full flex-col gap-1 rounded-sm py-1 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="flex w-full items-baseline justify-between gap-4">
                      <span className="min-w-0 truncate">{c.name}</span>
                      <span className="font-mono font-extrabold tabular-nums">{formatBalance(c.amount)}</span>
                    </span>
                    <span className="block h-3 w-full overflow-hidden rounded-sm bg-muted" aria-hidden="true">
                      <span className="block h-full rounded-sm" style={{ width: `${max ? (c.amount / max) * 100 : 0}%`, backgroundColor: c.color }} />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {stats.top.length > TOP_ROWS && (
            <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-4 self-start text-label font-extrabold text-up uppercase hover:underline">
              {showAll ? 'Show less' : `Show ${stats.top.length - TOP_ROWS} more`}
            </button>
          )}
        </>
      )}
    </Widget>
  )
}
