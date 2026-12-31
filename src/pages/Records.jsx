import { useDeferredValue, useMemo, useState } from 'react'
import { useLocation, useOutletContext } from 'react-router-dom'
import { format } from 'date-fns'
import { Filter, Plus, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import AccountFilter from '../components/AccountFilter.jsx'
import CategoryFilter from '../components/CategoryFilter.jsx'
import CategoryIcon from '../components/CategoryIcon.jsx'
import PeriodPicker from '../components/PeriodPicker.jsx'
import useData from '../hooks/useData.js'
import usePeriodTransactions from '../hooks/usePeriodTransactions.js'
import { byNewest, netWorthEffect } from '../data/ledger.js'
import { formatSigned, parseISODate, toCentavos } from '../lib/format.js'
import { makePeriod, periodFor } from '../lib/period.js'
import { describeRecord } from '../lib/records.js'

const ALL = 'all'
const EMPTY_FILTERS = { search: '', sort: 'newest', accountIds: [], categoryIds: [], type: ALL, min: '', max: '' }
const SORTS = {
  newest: ['Time (newest first)', byNewest],
  oldest: ['Time (oldest first)', (a, b) => byNewest(b, a)],
  high: ['Amount (highest first)', (a, b) => b.amount - a.amount],
  low: ['Amount (lowest first)', (a, b) => a.amount - b.amount],
}
const labelClass = 'text-label font-extrabold uppercase'

/* ------------------------------------------------------------------ filters */

function FilterSelect({ id, label, value, onChange, children }) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className={labelClass}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-10 w-full text-body data-[size=default]:h-10">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="max-h-96">{children}</SelectContent>
      </Select>
    </div>
  )
}

function Filters({ filters, set, accounts, categories, onReset }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label htmlFor="f-search" className={labelClass}>Search</Label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input id="f-search" type="search" value={filters.search} onChange={(e) => set({ search: e.target.value })} placeholder="Note, category, account…" className="h-10 pl-10" />
        </div>
      </div>

      <FilterSelect id="f-sort" label="Sort by" value={filters.sort} onChange={(sort) => set({ sort })}>
        {Object.entries(SORTS).map(([k, [l]]) => <SelectItem key={k} value={k} className="h-10 text-body">{l}</SelectItem>)}
      </FilterSelect>

      <div className="flex flex-col gap-2">
        <Label htmlFor="f-account" className={labelClass}>Accounts</Label>
        <AccountFilter id="f-account" accounts={accounts} value={filters.accountIds} onChange={(accountIds) => set({ accountIds })} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="f-category" className={labelClass}>Categories</Label>
        <CategoryFilter id="f-category" categories={categories} value={filters.categoryIds} onChange={(categoryIds) => set({ categoryIds })} />
      </div>

      <FilterSelect id="f-type" label="Record types" value={filters.type} onChange={(type) => set({ type })}>
        <SelectItem value={ALL} className="h-10 text-body">All record types</SelectItem>
        <SelectItem value="expense" className="h-10 text-body">Expense</SelectItem>
        <SelectItem value="income" className="h-10 text-body">Income</SelectItem>
        <SelectItem value="transfer" className="h-10 text-body">Transfer</SelectItem>
      </FilterSelect>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${labelClass} mb-2`}>Amount range (₱)</legend>
        <div className="grid grid-cols-2 gap-2">
          <Input aria-label="Minimum amount" inputMode="decimal" value={filters.min} onChange={(e) => set({ min: e.target.value })} placeholder="Min" className="h-10 font-mono" />
          <Input aria-label="Maximum amount" inputMode="decimal" value={filters.max} onChange={(e) => set({ max: e.target.value })} placeholder="Max" className="h-10 font-mono" />
        </div>
      </fieldset>

      <Button variant="outline" className="h-10" onClick={onReset}>Reset filter</Button>
    </div>
  )
}

/* ------------------------------------------------------------------ list */

const amountTone = (t) => (t.type === 'expense' ? 'text-down' : t.type === 'income' ? 'text-up' : 'text-foreground')

function RecordRow({ t, categoryById, accountById, onOpen }) {
  const { title } = describeRecord(t, categoryById, accountById)
  const account =
    t.type === 'transfer'
      ? `${accountById.get(t.accountId)?.name ?? '?'} \u2192 ${accountById.get(t.toAccountId)?.name ?? '?'}`
      : (accountById.get(t.accountId)?.name ?? '?')
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(t)}
        className="grid h-16 w-full grid-cols-[auto_1fr_auto] items-center gap-4 rounded-md bg-surface px-4 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring md:grid-cols-[auto_minmax(0,2fr)_minmax(0,1fr)_11rem]"
      >
        <CategoryIcon record={t} categoryById={categoryById} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{title}</span>
          <span className="block truncate text-label tracking-normal text-muted-foreground">
            <span className="md:hidden">{account}{t.note ? ' · ' : ''}</span>
            {t.note}
          </span>
        </span>
        <span className="hidden min-w-0 items-center gap-2 truncate text-muted-foreground md:flex">
          <span className="size-2 shrink-0 rounded-full bg-accent" aria-hidden="true" />
          <span className="truncate">{account}</span>
        </span>
        <span className="flex flex-col items-end">
          <span className={`font-mono font-extrabold tabular-nums ${amountTone(t)}`}>{formatSigned(t.amount, t.type)}</span>
          <span className="font-mono text-label font-extralight text-muted-foreground tabular-nums">{t.time ?? ''}</span>
        </span>
      </button>
    </li>
  )
}

function RecordList({ records, groupByDate, ...rowProps }) {
  if (!groupByDate) {
    return <ul className="flex flex-col gap-2">{records.map((t) => <RecordRow key={t.id} t={t} {...rowProps} />)}</ul>
  }
  const days = []
  for (const t of records) {
    if (days.at(-1)?.date !== t.date) days.push({ date: t.date, items: [] })
    days.at(-1).items.push(t)
  }
  return (
    <div className="flex flex-col gap-6">
      {days.map((d) => {
        const net = d.items.reduce((s, t) => s + netWorthEffect(t), 0)
        return (
          <section key={d.date} aria-label={format(parseISODate(d.date), 'MMMM d, yyyy')}>
            <header className="flex h-12 items-center justify-between px-4">
              <h3 className="font-semibold">{format(parseISODate(d.date), 'MMMM d, yyyy')}</h3>
              <span className={`font-mono text-muted-foreground tabular-nums`}>{formatSigned(net)}</span>
            </header>
            <ul className="flex flex-col gap-2">{d.items.map((t) => <RecordRow key={t.id} t={t} {...rowProps} />)}</ul>
          </section>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ page */

export default function Records() {
  const { openRecord } = useOutletContext()
  const { accounts, categories, accountById, categoryById, status } = useData()
  // Other pages can open Records pre-filtered: navigate('/records', { state: { period: {unit,start,end}, filters } }).
  const { state: linked } = useLocation()
  const [period, setPeriod] = useState(() =>
    linked?.period ? makePeriod(linked.period.unit, linked.period.start, linked.period.end) : periodFor('month'),
  )
  const [filters, setFilters] = useState(() => ({ ...EMPTY_FILTERS, ...linked?.filters }))
  const [filtersOpen, setFiltersOpen] = useState(false)
  const set = (patch) => setFilters((f) => ({ ...f, ...patch }))
  const search = useDeferredValue(filters.search)

  const { transactions, loading } = usePeriodTransactions(period.start)

  const records = useMemo(() => {
    const q = search.trim().toLowerCase()
    const min = filters.min ? toCentavos(filters.min) : null
    const max = filters.max ? toCentavos(filters.max) : null
    const picked = new Set(filters.categoryIds)
    const pickedAccounts = new Set(filters.accountIds)
    const inCategory = (t) => !picked.size || picked.has(t.categoryId) // transfers have no category
    const matches = (t) => {
      if (!q) return true
      const { title, detail } = describeRecord(t, categoryById, accountById)
      return [title, detail, accountById.get(t.accountId)?.name, (t.amount / 100).toFixed(2)].some((s) => s?.toLowerCase().includes(q))
    }
    return transactions
      .filter((t) => t.date <= period.end)
      .filter((t) => filters.type === ALL || t.type === filters.type)
      .filter((t) => !pickedAccounts.size || pickedAccounts.has(t.accountId) || pickedAccounts.has(t.toAccountId))
      .filter(inCategory)
      .filter((t) => (Number.isFinite(min) ? t.amount >= min : true) && (Number.isFinite(max) ? t.amount <= max : true))
      .filter(matches)
      .sort(SORTS[filters.sort][1])
  }, [transactions, period.end, filters, search, categoryById, accountById])

  const net = records.reduce((s, t) => s + netWorthEffect(t), 0)
  const filterProps = { filters, set, accounts, categories, onReset: () => setFilters(EMPTY_FILTERS) }
  const busy = loading || status === 'loading'

  return (
    <div className="mx-auto flex w-full max-w-screen-2xl gap-6">
      {/* Filters: sidebar on desktop, sheet on phones */}
      <aside className="hidden w-72 shrink-0 lg:block" aria-label="Record filters">
        <div className="sticky top-20 rounded-lg border bg-surface p-6">
          <div className="mb-6 flex items-center justify-between">
            <h1 className="font-display text-body font-extrabold">Records</h1>
            <Button size="icon" className="bg-accent text-ink hover:bg-accent/90" aria-label="Add record" onClick={() => openRecord()}>
              <Plus className="size-4" />
            </Button>
          </div>
          <Filters {...filterProps} />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2 lg:grid-cols-1">
          <Button variant="outline" className="h-10 lg:hidden" onClick={() => setFiltersOpen(true)}>
            <Filter className="size-4" /> Filters
          </Button>
          <PeriodPicker period={period} onChange={setPeriod} />
          <span className="lg:hidden" />
        </div>

        <div className="flex h-16 items-center justify-between gap-4 rounded-lg border bg-surface px-4" aria-live="polite">
          <p className="font-semibold">{busy ? 'Loading records…' : `Found ${records.length} record${records.length === 1 ? '' : 's'}`}</p>
          {!busy && <p className={`font-mono font-extrabold tabular-nums ${net < 0 ? 'text-down' : net > 0 ? 'text-up' : ''}`}>{formatSigned(net)}</p>}
        </div>

        {busy ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            {Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-16 w-full" />)}
          </div>
        ) : records.length === 0 ? (
          <div className="flex flex-col items-center gap-4 rounded-lg border-2 border-dashed p-12 text-center">
            <p className="font-display font-extrabold">No records match</p>
            <p className="text-muted-foreground">Try another period or reset the filters.</p>
            <div className="flex gap-2">
              <Button variant="outline" className="h-10" onClick={() => setFilters(EMPTY_FILTERS)}>Reset filter</Button>
              <Button className="h-10 bg-accent text-ink hover:bg-accent/90" onClick={() => openRecord()}><Plus className="size-4" /> Record</Button>
            </div>
          </div>
        ) : (
          <RecordList
            records={records}
            groupByDate={filters.sort === 'newest' || filters.sort === 'oldest'}
            categoryById={categoryById}
            accountById={accountById}
            onOpen={(t) => openRecord(t)}
          />
        )}
      </div>

      <Sheet open={filtersOpen} onOpenChange={setFiltersOpen}>
        <SheetContent side="left" className="w-full overflow-y-auto sm:max-w-sm">
          <SheetHeader className="p-6 pb-0">
            <SheetTitle className="font-display text-body font-extrabold">Filters</SheetTitle>
          </SheetHeader>
          <div className="p-6"><Filters {...filterProps} /></div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
