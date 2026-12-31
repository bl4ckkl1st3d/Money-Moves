import { useMemo, useState } from 'react'
import { ChevronRight, Pencil, Plus, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import CategoryIcon from '../CategoryIcon.jsx'
import { CategorySelect } from '../RecordSheet.jsx'
import ProgressBar from './ProgressBar.jsx'
import useData from '../../hooks/useData.js'
import { useBudgets, useOpenBudgetRecords } from '../../hooks/usePlans.js'
import { budgetFields } from '../../data/plans.js'
import { suggestLimit } from '../../lib/budgets.js'
import { centavosToInput, formatBalance, formatShortMoney, toCentavos, todayISO } from '../../lib/format.js'

const labelClass = 'text-label font-extrabold uppercase'

/** "₱1,200 left · ₱80/day" / "On pace to go over by ₱300" / "Over by ₱300". */
export function BudgetLine({ row, month }) {
  const daysLeft = month.days - month.day + 1
  if (row.state === 'over') {
    return (
      <p className="flex items-center gap-1 text-label font-extrabold tracking-normal text-down">
        <TriangleAlert className="size-3" aria-hidden="true" /> Over by {formatShortMoney(-row.left)}
      </p>
    )
  }
  if (row.state === 'warn') {
    return (
      <p className="flex items-center gap-1 text-label font-extrabold tracking-normal text-down">
        <TriangleAlert className="size-3" aria-hidden="true" /> On pace to go over by {formatShortMoney(row.projected - row.budget.limit)}
      </p>
    )
  }
  return (
    <p className="text-label font-extrabold tracking-normal text-up">
      {formatShortMoney(row.left)} left · {formatShortMoney(Math.floor(row.left / daysLeft))}/day
    </p>
  )
}

export function BudgetRow({ row, month, pace, categoryById, onOpen, onEdit }) {
  return (
    <li className="flex items-center gap-2 py-4">
      <button type="button" onClick={() => onOpen(row)} className="flex min-w-0 flex-1 items-center gap-4 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <CategoryIcon record={{ type: 'expense', categoryId: row.category.id }} categoryById={categoryById} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-baseline justify-between gap-4">
            <span className="truncate font-semibold">{row.category.name}</span>
            <span className={`shrink-0 font-mono font-extrabold tabular-nums ${row.state === 'over' ? 'text-down' : ''}`}>{formatBalance(row.spent)}</span>
          </span>
          <ProgressBar ratio={row.ratio} marker={pace} label={`${row.category.name}: ${Math.round(row.ratio * 100)}% of budget used`} />
          <span className="flex items-baseline justify-between gap-4">
            <BudgetLine row={row} month={month} />
            <span className="shrink-0 font-mono text-label tracking-normal text-muted-foreground tabular-nums">of {formatShortMoney(row.budget.limit)}</span>
          </span>
        </span>
      </button>
      {onEdit && (
        <Button variant="ghost" size="icon" className="size-10 shrink-0" aria-label={`Edit ${row.category.name} budget`} onClick={() => onEdit(row.budget)}>
          <Pencil className="size-4" aria-hidden="true" />
        </Button>
      )}
    </li>
  )
}

function BudgetForm({ budget, transactions, onDone }) {
  const { categories, budgets, saveBudget, deleteBudget } = useData()
  const today = todayISO()
  const [categoryId, setCategoryId] = useState(budget?.categoryId ?? null)
  const [limit, setLimit] = useState(budget ? centavosToInput(budget.limit) : '')
  const [error, setError] = useState(null)
  const taken = useMemo(() => new Set(budgets.map((b) => b.categoryId)), [budgets])
  const suggestion = categoryId ? suggestLimit(categoryId, categories, transactions, today) : 0

  const save = (e) => {
    e.preventDefault()
    const fields = { categoryId, limit: toCentavos(limit) }
    try {
      budgetFields(fields, today) // same checks the store runs; shows the message here instead of a toast
    } catch (err) {
      return setError(err.message)
    }
    saveBudget(fields).catch((err) => toast.error(`Couldn't save: ${err.message}`))
    toast.success(budget ? 'Budget updated' : 'Budget added')
    onDone()
  }
  const remove = () => {
    deleteBudget(budget.categoryId).catch((err) => toast.error(`Couldn't delete: ${err.message}`))
    toast.success('Budget removed')
    onDone()
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label htmlFor="bud-category" className={labelClass}>Category</Label>
        {budget ? (
          <p className="font-semibold">{categories.find((c) => c.id === budget.categoryId)?.name}</p>
        ) : (
          <CategorySelect id="bud-category" value={categoryId} onChange={setCategoryId} categories={categories} type="expense" onlyKind="expense" exclude={taken} />
        )}
        <p className="text-label tracking-normal text-muted-foreground">A budget on a group (like Food &amp; Drinks) covers all its subcategories.</p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="bud-limit" className={labelClass}>Monthly limit</Label>
        <Input id="bud-limit" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} className="h-12 font-mono text-body font-extrabold" placeholder="0.00" autoFocus={!!budget} />
        {suggestion > 0 && (
          <p className="text-label tracking-normal text-muted-foreground">
            Your last 3 months averaged about <span className="font-mono font-extrabold text-foreground">{formatBalance(suggestion)}</span>.{' '}
            <button type="button" className="font-extrabold text-up hover:underline" onClick={() => setLimit(centavosToInput(suggestion))}>Use it</button>
          </p>
        )}
      </div>
      {error && <p role="alert" className="text-down">{error}</p>}
      <DialogFooter className="gap-2 sm:justify-between">
        {budget ? <Button type="button" variant="ghost" className="h-10 text-down" onClick={remove}>Remove budget</Button> : <span />}
        <Button type="submit" className="h-10 bg-accent px-6 text-body font-semibold text-ink hover:bg-accent/90">{budget ? 'Save' : 'Add budget'}</Button>
      </DialogFooter>
    </form>
  )
}

export function BudgetDialog({ open, budget, transactions, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-body font-extrabold">{budget ? 'Edit budget' : 'New budget'}</DialogTitle>
          <DialogDescription>A monthly spending limit. Counts expenses from every account, minus refunds.</DialogDescription>
        </DialogHeader>
        {open && <BudgetForm key={budget?.id ?? 'new'} budget={budget} transactions={transactions} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

/** Unbudgeted expense groups you spent on lately, with a suggested limit each. */
function Suggestions({ transactions, today, onAdd }) {
  const { categories, categoryById, budgets } = useData()
  const list = useMemo(() => {
    const taken = new Set(budgets.map((b) => b.categoryId))
    return categories
      .filter((c) => !c.parentId && c.kind === 'expense' && !c.archived && !taken.has(c.id))
      .map((c) => ({ category: c, limit: suggestLimit(c.id, categories, transactions, today) }))
      .filter((s) => s.limit > 0)
      .sort((a, b) => b.limit - a.limit)
  }, [categories, budgets, transactions, today])
  if (!list.length) return null
  return (
    <section aria-label="Suggested budgets" className="flex flex-col gap-2">
      <h3 className="text-label font-extrabold text-muted-foreground uppercase">Suggested from your last 3 months</h3>
      <ul className="divide-y border-y">
        {list.map(({ category, limit }) => (
          <li key={category.id} className="flex h-16 items-center gap-4">
            <CategoryIcon record={{ type: 'expense', categoryId: category.id }} categoryById={categoryById} />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{category.name}</span>
              <span className="block font-mono text-label tracking-normal text-muted-foreground tabular-nums">about {formatBalance(limit)} a month</span>
            </span>
            <Button variant="outline" className="h-10" onClick={() => onAdd(category, limit)}>
              <Plus className="size-4" aria-hidden="true" /> Add
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function BudgetsPanel() {
  const { categoryById, saveBudget } = useData()
  const { status, transactions, loading, today } = useBudgets()
  const [dialog, setDialog] = useState({ open: false, budget: null })
  const openRecords = useOpenBudgetRecords()
  const { month, total, rows, pace } = status

  const addSuggested = (category, limit) => {
    saveBudget({ categoryId: category.id, limit }).catch((err) => toast.error(`Couldn't save: ${err.message}`))
    toast.success(`${category.name}: ${formatBalance(limit)} a month`)
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24 w-full md:w-96" />
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  }

  const daysLeft = month.days - month.day + 1
  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {rows.length ? (
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-muted-foreground">
              {total.left < 0 ? `Over budget in ${month.label}` : `Left to spend in ${month.label}`} · {daysLeft} day{daysLeft === 1 ? '' : 's'} to go
            </p>
            <p className={`font-mono text-figure font-extrabold tabular-nums ${total.left < 0 ? 'text-down' : ''}`}>{formatBalance(Math.abs(total.left))}</p>
            <p className="font-mono text-muted-foreground tabular-nums">
              {formatBalance(total.spent)} spent of {formatBalance(total.limit)}
            </p>
          </div>
        ) : (
          <div className="flex max-w-xl flex-col gap-2">
            <p className="font-display text-display font-extralight">No budgets yet</p>
            <p className="text-muted-foreground">Set a monthly limit for a category and see how much is left as the month goes. Start from a suggestion below, or add your own.</p>
          </div>
        )}
        <Button className="h-10 bg-accent px-4 text-ink hover:bg-accent/90" onClick={() => setDialog({ open: true, budget: null })}>
          <Plus className="size-4" aria-hidden="true" /> Add budget
        </Button>
      </div>

      {rows.length > 0 && (
        <section aria-label={`Budgets for ${month.label}`} className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <h3 className="text-label font-extrabold text-muted-foreground uppercase">{month.label}</h3>
            <span className="flex items-center gap-2 text-label tracking-normal text-muted-foreground">
              <span className="h-4 w-0.5 rounded-full bg-foreground" aria-hidden="true" /> even pace for today
            </span>
          </div>
          <ul className="divide-y border-y">
            {rows.map((row) => (
              <BudgetRow
                key={row.budget.id}
                row={row}
                month={month}
                pace={pace}
                categoryById={categoryById}
                onOpen={(r) => openRecords(r, month)}
                onEdit={(budget) => setDialog({ open: true, budget })}
              />
            ))}
          </ul>
          <p className="flex items-center gap-1 text-label tracking-normal text-muted-foreground">
            Tap a budget to see its records <ChevronRight className="size-3" aria-hidden="true" />
          </p>
        </section>
      )}

      <Suggestions transactions={transactions} today={today} onAdd={addSuggested} />

      <BudgetDialog open={dialog.open} budget={dialog.budget} transactions={transactions} onOpenChange={(open) => setDialog((s) => ({ ...s, open }))} />
    </div>
  )
}
