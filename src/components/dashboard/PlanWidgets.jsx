// Dashboard cards for the Plan page: Budgets, Upcoming (recurring), Goals.
// They always show the current month / today, whatever period the dashboard is on.
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import Widget, { Skeleton, WidgetEmpty } from './Widget.jsx'
import useData from '../../hooks/useData.js'
import { BudgetRow } from '../plan/Budgets.jsx'
import { UpcomingRow } from '../plan/Recurring.jsx'
import { useBudgets, useDueActions, useOpenBudgetRecords } from '../../hooks/usePlans.js'
import { GoalRow } from '../plan/Goals.jsx'
import ProgressBar from '../plan/ProgressBar.jsx'
import { formatBalance, todayISO } from '../../lib/format.js'
import { upcoming } from '../../lib/recurring.js'

const SHOWN = 5

function MoreLink({ to, children }) {
  return (
    <Link to={to} className="flex items-center gap-1 text-label font-extrabold text-up uppercase hover:underline">
      {children} <ChevronRight className="size-3" aria-hidden="true" />
    </Link>
  )
}

function AddLink({ to, children }) {
  return (
    <Button asChild className="h-10 bg-accent px-4 text-body font-semibold text-ink hover:bg-accent/90">
      <Link to={to}>
        <Plus className="size-4" aria-hidden="true" /> {children}
      </Link>
    </Button>
  )
}

const ListSkeleton = () => (
  <div className="flex flex-col gap-4" aria-hidden="true">
    <Skeleton className="h-12 w-48" />
    <Skeleton className="h-12 w-full" />
    <Skeleton className="h-12 w-full" />
  </div>
)

export function BudgetsWidget() {
  const { categoryById } = useData()
  const { status, loading } = useBudgets()
  const openRecords = useOpenBudgetRecords()
  const { month, rows, total, pace } = status
  // Most at risk first: over, then on pace to go over, then by how much is used.
  const top = useMemo(() => {
    const rank = { over: 0, warn: 1, ok: 2 }
    return [...rows].sort((a, b) => rank[a.state] - rank[b.state] || b.ratio - a.ratio).slice(0, SHOWN)
  }, [rows])

  return (
    <Widget title={`Budgets · ${month.label}`} aside={rows.length > 0 && <MoreLink to="/plan?tab=budgets">All</MoreLink>}>
      {loading ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <WidgetEmpty action={<AddLink to="/plan?tab=budgets">Set a budget</AddLink>}>Set monthly limits and see what&apos;s left to spend.</WidgetEmpty>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-muted-foreground">{total.left < 0 ? 'Over budget by' : 'Left to spend'}</span>
              <span className={`font-mono font-extrabold tabular-nums ${total.left < 0 ? 'text-down' : ''}`}>{formatBalance(Math.abs(total.left))}</span>
            </div>
            <ProgressBar ratio={total.ratio} marker={pace} label={`${Math.round(total.ratio * 100)}% of all budgets used`} />
          </div>
          <ul className="divide-y border-t">
            {top.map((row) => (
              <BudgetRow key={row.budget.id} row={row} month={month} pace={pace} categoryById={categoryById} onOpen={(r) => openRecords(r, month)} />
            ))}
          </ul>
        </div>
      )}
    </Widget>
  )
}

export function UpcomingWidget() {
  const { status, recurring, categoryById, accountById } = useData()
  const actions = useDueActions()
  const today = todayISO()
  const items = useMemo(() => upcoming(recurring, today, 14), [recurring, today])
  const due = items.filter((i) => i.date <= today && !i.rule.autoPost)
  const shown = [...due, ...items.filter((i) => !due.includes(i))].slice(0, SHOWN)

  return (
    <Widget
      title="Upcoming"
      aside={recurring.length > 0 && (due.length ? <span className="text-label font-extrabold text-down uppercase">{due.length} due</span> : <MoreLink to="/plan?tab=recurring">All</MoreLink>)}
    >
      {status !== 'ready' ? (
        <ListSkeleton />
      ) : recurring.length === 0 ? (
        <WidgetEmpty action={<AddLink to="/plan?tab=recurring">Add a bill</AddLink>}>Add rent, subscriptions or salary once and they&apos;re recorded for you.</WidgetEmpty>
      ) : shown.length === 0 ? (
        <WidgetEmpty>Nothing due in the next 2 weeks.</WidgetEmpty>
      ) : (
        <ul className="divide-y">
          {shown.map((item) => (
            <UpcomingRow key={`${item.rule.id}|${item.date}`} item={item} today={today} categoryById={categoryById} accountById={accountById} actions={actions} />
          ))}
        </ul>
      )}
    </Widget>
  )
}

export function GoalsWidget() {
  const { status, goals } = useData()
  const today = todayISO()
  const live = goals.filter((g) => g.status !== 'archived')
  const shown = [...live].sort((a, b) => Number(a.status === 'achieved') - Number(b.status === 'achieved')).slice(0, SHOWN)

  return (
    <Widget title="Savings goals" aside={live.length > 0 && <MoreLink to="/plan?tab=goals">All</MoreLink>}>
      {status !== 'ready' ? (
        <ListSkeleton />
      ) : live.length === 0 ? (
        <WidgetEmpty action={<AddLink to="/plan?tab=goals">Add a goal</AddLink>}>Save up for something and track how close you are.</WidgetEmpty>
      ) : (
        <ul className="divide-y">
          {shown.map((goal) => <GoalRow key={goal.id} goal={goal} today={today} compact />)}
        </ul>
      )}
    </Widget>
  )
}
