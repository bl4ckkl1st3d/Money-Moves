import { useMemo, useRef, useState } from 'react'
import { useNavigate, useOutletContext } from 'react-router-dom'
import { Check, Eye, LayoutGrid, Pencil, Plus, RotateCcw, TriangleAlert, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import {
  BalanceTrendSkeleton,
  BalanceTrendWidget,
  ExpensesSkeleton,
  ExpensesWidget,
  OverviewSkeleton,
  OverviewWidget,
  RecordsSkeleton,
  RecordsWidget,
  SpendingCalendarSkeleton,
  SpendingCalendarWidget,
} from '../components/dashboard/widgets.jsx'
import useData from '../hooks/useData.js'
import usePeriodTransactions from '../hooks/usePeriodTransactions.js'
import useAccountSelection from '../hooks/useAccountSelection.js'
import AccountDialog from '../components/AccountDialog.jsx'
import NatureWidget from '../components/dashboard/NatureWidget.jsx'
import { BudgetsWidget, GoalsWidget, UpcomingWidget } from '../components/dashboard/PlanWidgets.jsx'
import EditableGrid from '../components/dashboard/EditableGrid.jsx'
import useDashboardLayout from '../hooks/useDashboardLayout.js'
import usePeriodSlide from '../hooks/usePeriodSlide.js'
import { formatBalance } from '../lib/format.js'
import { periodFor } from '../lib/period.js'
import PeriodPicker from '../components/PeriodPicker.jsx'
import { dashboardStats } from '../lib/transactions.js'

// Reference layout: account strip → period switcher → widget grid.
// Widgets are 3-up on desktop, 2-up on tablets and 1-up on phones (DESIGN.md §6 exception).
const GRID = 'grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3'

// Every dashboard card, in default order. Ids are stored in the saved layout: don't rename them.
const CARDS = [
  { id: 'overview', title: 'Overview' },
  { id: 'trend', title: 'Balance Trend' },
  { id: 'expenses', title: 'Expenses Structure' },
  { id: 'calendar', title: 'Spending calendar' },
  { id: 'records', title: 'Last records' },
  { id: 'nature', title: 'Nature of Spending' },
  { id: 'budgets', title: 'Budgets' },
  { id: 'upcoming', title: 'Upcoming' },
  { id: 'goals', title: 'Savings goals' },
]
const CARD_IDS = CARDS.map((c) => c.id)
// Card bodies that slide when the period changes (not the cards with their own range: Nature, and the
// Plan cards, which always show this month / today).
const OWN_RANGE = ['nature', 'budgets', 'upcoming', 'goals']
const CARD_SLIDE_TARGETS = `[data-card]${OWN_RANGE.map((id) => `:not([data-card="${id}"])`).join('')} [data-widget-body]`
const titleOf = (id) => CARDS.find((c) => c.id === id)?.title ?? id

function AccountsStrip({ accounts, loading, selected, onToggle, onSelectAll, onEdit }) {
  if (loading) {
    return (
      <div className="flex gap-4">
        <Skeleton className="h-20 w-full md:w-72" />
      </div>
    )
  }
  const allOn = accounts.every((a) => selected.has(a.id))
  return (
    <section aria-label="Accounts" className="flex flex-col gap-2">
      <div className="flex h-6 items-center justify-between">
        <h2 className="text-label font-extrabold text-muted-foreground uppercase">
          Showing {allOn ? 'all accounts' : `${selected.size} of ${accounts.length} account${accounts.length === 1 ? '' : 's'}`}
        </h2>
        {accounts.length > 1 && (
          <button type="button" onClick={onSelectAll} className="text-label font-extrabold text-up uppercase hover:underline">
            {allOn ? 'Only first' : 'Select all'}
          </button>
        )}
      </div>
      <ul className="flex snap-x gap-4 overflow-x-auto pb-2">
        {accounts.map((a) => {
          const on = selected.has(a.id)
          return (
            <li key={a.id} className="relative w-64 shrink-0 snap-start md:w-72">
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onToggle(a.id)}
                className={`flex h-20 w-full items-center gap-4 rounded-lg border-2 bg-surface pl-4 pr-12 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring ${on ? 'border-accent' : 'border-border opacity-60'}`}
              >
                <span className={`flex size-12 shrink-0 items-center justify-center rounded-md ${on ? 'bg-accent text-ink' : 'bg-muted text-muted-foreground'}`}>
                  <Wallet className="size-6" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display font-extrabold">{a.name}</span>
                  <span className={`block truncate font-mono font-extrabold tabular-nums ${a.balance < 0 ? 'text-down' : ''}`}>
                    {formatBalance(a.balance)}
                  </span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onEdit(a)}
                aria-label={`Edit ${a.name}`}
                className="absolute top-2 right-2 flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Pencil className="size-4" aria-hidden="true" />
              </button>
            </li>
          )
        })}
        <li className="w-64 shrink-0 snap-start md:w-72">
          <button
            type="button"
            onClick={() => onEdit(null)}
            className="flex h-20 w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus className="size-4" aria-hidden="true" /> Add account
          </button>
        </li>
      </ul>
    </section>
  )
}

const SKELETONS = {
  overview: OverviewSkeleton,
  trend: BalanceTrendSkeleton,
  expenses: ExpensesSkeleton,
  calendar: SpendingCalendarSkeleton,
  records: RecordsSkeleton,
}

// Firestore error codes that mean "the project isn't set up yet", with what to do about it.
const SETUP_HINTS = {
  'permission-denied': 'Firestore refused access. Publish the rules from firestore.rules in Firebase Console → Firestore Database → Rules.',
  'not-found': 'The Firestore database doesn\u2019t exist yet. Create it in Firebase Console → Firestore Database.',
  'failed-precondition': 'Firestore needs an index or setup step. Check the browser console for a link that creates it.',
  unavailable: 'You\u2019re offline and this device has no saved copy yet. Connect once to load your data.',
}

function LoadError({ error }) {
  const hint = SETUP_HINTS[error?.code]
  return (
    <div role="alert" className="flex flex-col gap-4 rounded-lg border border-down bg-surface p-6 md:flex-row md:items-center">
      <TriangleAlert className="size-6 shrink-0 text-down" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="font-display font-extrabold">Couldn't load your records</p>
        <p className="text-muted-foreground">
          {hint ?? 'Your data is safe. This is usually a dropped connection or an expired sign-in.'}
          {error?.code && <span className="ml-2 font-mono text-label">({error.code})</span>}
        </p>
      </div>
      <Button variant="outline" className="h-10 px-4 text-body" onClick={() => window.location.reload()}>
        Try again
      </Button>
    </div>
  )
}

export default function Dashboard() {
  const { openRecord } = useOutletContext()
  const data = useData()
  const [period, setPeriod] = useState(() => periodFor('month'))
  const [accountDialog, setAccountDialog] = useState({ open: false, account: null })
  const layout = useDashboardLayout(CARD_IDS)
  const [editing, setEditing] = useState(false)

  const activeAccounts = useMemo(() => data.accounts.filter((a) => !a.archived), [data.accounts])
  const { selected, toggle, selectAll } = useAccountSelection(activeAccounts)
  const balance = activeAccounts.reduce((sum, a) => (selected.has(a.id) ? sum + a.balance : sum), 0)

  // Expenses Structure slice → Records, filtered to that category (+ its subcategories), period and accounts.
  const navigate = useNavigate()
  const openCategory = (slice) => {
    const groups = new Set(slice.groupIds)
    const categoryIds = data.categories.filter((c) => groups.has(c.id) || groups.has(c.parentId)).map((c) => c.id)
    const allAccounts = activeAccounts.every((a) => selected.has(a.id))
    navigate('/records', {
      state: {
        period: { unit: shown.unit, start: shown.start, end: shown.end },
        filters: { type: 'expense', categoryIds, accountIds: allAccounts ? [] : [...selected] },
      },
    })
  }

  // "+N more" → Records with the same period and accounts.
  const openAllRecords = () => {
    const allAccounts = activeAccounts.every((a) => selected.has(a.id))
    navigate('/records', {
      state: { period: { unit: shown.unit, start: shown.start, end: shown.end }, filters: { accountIds: allAccounts ? [] : [...selected] } },
    })
  }

  // Switching period keeps the old cards up (dimmed) until the new records arrive, then slides the
  // new numbers in. `shown` is the period whose data is on screen; the picker shows `period` at once.
  const { transactions, loading: txLoading, stale, error: txError } = usePeriodTransactions(period.start, { keepPrevious: true })
  const [shown, setShown] = useState(period)
  if (!txLoading && shown !== period) setShown(period) // derived state: adopt the new period once its data is in
  const stats = useMemo(
    () => dashboardStats(transactions, shown, balance, data.categoryById, selected),
    [transactions, shown, balance, data.categoryById, selected],
  )
  // Charts redraw from scratch (and the dials rev) whenever the period or the accounts change.
  const animKey = `${shown.start}|${shown.end}|${[...selected].sort().join()}`
  const pageRef = useRef(null)
  usePeriodSlide(pageRef, period, '[data-period-label]') // label: as soon as you pick
  usePeriodSlide(pageRef, shown, CARD_SLIDE_TARGETS) // cards: once their new numbers are in

  const error = data.status === 'error' || txError
  const loading = data.status === 'loading' || (txLoading && !stale)
  const hasAnyAccountData = data.accounts.some((a) => a.balance !== 0) || transactions.length > 0

  return (
    <div ref={pageRef} className="flex flex-col gap-4">
      {!error && !loading && !editing && (
        <Button variant="outline" className="h-10 self-end" onClick={() => setEditing(true)}>
          <LayoutGrid className="size-4" aria-hidden="true" /> Customize dashboard
        </Button>
      )}
      {editing && (
        <div className="sticky top-16 z-40 flex flex-wrap items-center gap-2 rounded-lg border-2 border-accent bg-surface p-2 pl-4">
          <p className="min-w-0 flex-1 font-semibold">Drag the grip or use the arrows to move cards. Hide the ones you don&apos;t need.</p>
          {layout.isCustom && (
            <Button variant="ghost" className="h-10" onClick={layout.reset}>
              <RotateCcw className="size-4" aria-hidden="true" /> Reset
            </Button>
          )}
          <Button className="h-10 bg-accent px-4 text-ink hover:bg-accent/90" onClick={() => setEditing(false)}>
            <Check className="size-4" aria-hidden="true" /> Done
          </Button>
        </div>
      )}

      {!error && (
        <AccountsStrip
          accounts={activeAccounts}
          loading={data.status === 'loading'}
          selected={selected}
          onToggle={toggle}
          onSelectAll={selectAll}
          onEdit={(account) => setAccountDialog({ open: true, account })}
        />
      )}

      <PeriodPicker period={period} onChange={setPeriod} />

      {error ? (
        <LoadError error={data.error || txError} />
      ) : loading ? (
        <div className={GRID} aria-busy="true" aria-label="Loading dashboard">
          {layout.visible.map((id) => {
            const Skel = SKELETONS[id]
            return Skel ? <Skel key={id} /> : null
          })}
        </div>
      ) : (
        <EditableGrid
          className={`${GRID} transition-opacity duration-200 ${stale ? 'opacity-60' : ''}`}
          editing={editing}
          onReorder={(visible) => layout.setOrder([...visible, ...layout.hidden])}
          onHide={layout.hide}
          cards={layout.visible.map((id) => ({
            id,
            title: titleOf(id),
            node: {
              overview: <OverviewWidget stats={stats} animKey={animKey} />,
              trend: <BalanceTrendWidget stats={stats} period={shown} animKey={animKey} />,
              expenses: <ExpensesWidget stats={stats} onSelect={openCategory} animKey={animKey} />,
              calendar: <SpendingCalendarWidget stats={stats} period={shown} />,
              records: (
                <RecordsWidget
                  stats={stats}
                  periodLabel={shown.label}
                  onSeeAll={openAllRecords}
                  onRecord={() => openRecord()}
                  onOpen={(record) => openRecord(record)}
                  categoryById={data.categoryById}
                  accountById={data.accountById}
                  hasAnyAccountData={hasAnyAccountData}
                />
              ),
              budgets: <BudgetsWidget />,
              upcoming: <UpcomingWidget />,
              goals: <GoalsWidget />,
              nature: <NatureWidget accountIds={selected} allAccounts={activeAccounts.every((a) => selected.has(a.id))} animKey={animKey} />,
            }[id],
          }))}
        />
      )}

      {!error && editing && layout.hidden.length > 0 && (
        <section aria-label="Hidden cards" className="flex flex-wrap items-center gap-2 rounded-lg border-2 border-dashed p-4">
          <span className="mr-2 text-label font-extrabold text-muted-foreground uppercase">Hidden</span>
          {layout.hidden.map((id) => (
            <Button key={id} variant="outline" className="h-10" onClick={() => layout.show(id)}>
              <Eye className="size-4" aria-hidden="true" /> {titleOf(id)}
            </Button>
          ))}
        </section>
      )}

      <AccountDialog
        open={accountDialog.open}
        account={accountDialog.account}
        onOpenChange={(open) => setAccountDialog((s) => ({ ...s, open }))}
      />
    </div>
  )
}
