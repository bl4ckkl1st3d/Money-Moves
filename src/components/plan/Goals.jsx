import { useState } from 'react'
import { Archive, ArchiveRestore, Minus, Pencil, Plus, Trophy, TriangleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import ProgressBar from './ProgressBar.jsx'
import useData from '../../hooks/useData.js'
import { goalEntry, goalFields } from '../../data/plans.js'
import { centavosToInput, formatBalance, formatShortMoney, formatDate, formatSigned, toCentavos, todayISO } from '../../lib/format.js'
import { goalProgress, shortAccounts } from '../../lib/goals.js'

const labelClass = 'text-label font-extrabold uppercase'
const field = 'flex flex-col gap-2'
const NO_ACCOUNT = '__none__'

/* ------------------------------------------------------------------ dialogs */

function GoalForm({ goal, onDone }) {
  const { accounts, saveGoal, deleteGoal, setGoalStatus } = useData()
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? centavosToInput(goal.target) : '')
  const [targetDate, setTargetDate] = useState(goal?.targetDate ?? '')
  const [accountId, setAccountId] = useState(goal?.accountId ?? NO_ACCOUNT)
  const [error, setError] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const save = (e) => {
    e.preventDefault()
    const fields = { name, target: toCentavos(target), targetDate, accountId: accountId === NO_ACCOUNT ? null : accountId }
    try {
      goalFields(fields)
    } catch (err) {
      return setError(err.message)
    }
    saveGoal(goal, fields).catch((err) => toast.error(`Couldn't save: ${err.message}`))
    toast.success(goal ? 'Goal updated' : 'Goal added')
    onDone()
  }
  const archive = () => {
    setGoalStatus(goal, goal.status === 'archived' ? 'active' : 'archived').catch((err) => toast.error(err.message))
    toast.success(goal.status === 'archived' ? `${goal.name} restored` : `${goal.name} archived`)
    onDone()
  }
  const remove = () => {
    deleteGoal(goal).catch((err) => toast.error(`Couldn't delete: ${err.message}`))
    toast.success('Goal deleted')
    onDone()
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <div className={field}>
        <Label htmlFor="goal-name" className={labelClass}>Name</Label>
        <Input id="goal-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="h-10" placeholder="e.g. Emergency fund, New laptop" autoFocus />
      </div>
      <div className={field}>
        <Label htmlFor="goal-target" className={labelClass}>Target amount</Label>
        <Input id="goal-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} className="h-12 font-mono text-body font-extrabold" placeholder="0.00" />
      </div>
      <div className={field}>
        <Label htmlFor="goal-date" className={labelClass}>Reach it by</Label>
        <Input id="goal-date" type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} className="h-10" />
        <p className="text-label tracking-normal text-muted-foreground">Optional. With a date, the goal shows how much to put aside each month.</p>
      </div>
      <div className={field}>
        <Label htmlFor="goal-account" className={labelClass}>Kept in</Label>
        <Select value={accountId} onValueChange={setAccountId}>
          <SelectTrigger id="goal-account" className="h-10 w-full text-body data-[size=default]:h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_ACCOUNT} className="h-10 text-body">Any account</SelectItem>
            {accounts.filter((a) => !a.archived || a.id === accountId).map((a) => (
              <SelectItem key={a.id} value={a.id} className="h-10 text-body">{a.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-label tracking-normal text-muted-foreground">Optional. You&apos;ll get a warning if that account holds less than its goals.</p>
      </div>
      {error && <p role="alert" className="text-down">{error}</p>}
      {goal && confirmDelete ? (
        <div className="flex gap-2">
          <Button type="button" variant="outline" className="h-10 flex-1" onClick={() => setConfirmDelete(false)}>Keep it</Button>
          <Button type="button" className="h-10 flex-1 bg-down text-surface hover:bg-down/90" onClick={remove}>Delete goal</Button>
        </div>
      ) : (
        <DialogFooter className="gap-2 sm:justify-between">
          {goal ? (
            <span className="flex gap-2">
              <Button type="button" variant="ghost" className="h-10" onClick={archive}>
                {goal.status === 'archived' ? <ArchiveRestore className="size-4" aria-hidden="true" /> : <Archive className="size-4" aria-hidden="true" />}
                {goal.status === 'archived' ? 'Restore' : 'Archive'}
              </Button>
              <Button type="button" variant="ghost" className="h-10 text-down" onClick={() => setConfirmDelete(true)}>Delete…</Button>
            </span>
          ) : <span />}
          <Button type="submit" className="h-10 bg-accent px-6 text-body font-semibold text-ink hover:bg-accent/90">{goal ? 'Save' : 'Add goal'}</Button>
        </DialogFooter>
      )}
    </form>
  )
}

export function GoalDialog({ open, goal, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-body font-extrabold">{goal ? 'Edit goal' : 'New savings goal'}</DialogTitle>
          <DialogDescription>Something you&apos;re saving up for.</DialogDescription>
        </DialogHeader>
        {open && <GoalForm key={goal?.id ?? 'new'} goal={goal} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function MoneyForm({ goal, mode, onDone }) {
  const { moveGoalMoney } = useData()
  const p = goalProgress(goal, todayISO())
  const [amount, setAmount] = useState(mode === 'add' && p.perMonth ? centavosToInput(Math.min(p.perMonth, p.left)) : '')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState(null)

  const save = (e) => {
    e.preventDefault()
    const value = toCentavos(amount)
    if (!(value > 0)) return setError('Enter an amount above zero.')
    if (mode === 'take' && value > p.saved) return setError(`Only ${formatBalance(p.saved)} is saved in this goal.`)
    const entry = { amount: mode === 'add' ? value : -value, date, note }
    try {
      goalEntry(entry, 'check')
    } catch (err) {
      return setError(err.message)
    }
    moveGoalMoney(goal, entry).catch((err) => toast.error(`Couldn't save: ${err.message}`))
    const reached = mode === 'add' && p.saved + value >= goal.target
    toast.success(reached ? `${goal.name} reached!` : mode === 'add' ? `${formatBalance(value)} added to ${goal.name}` : `${formatBalance(value)} taken from ${goal.name}`)
    onDone()
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <div className={field}>
        <Label htmlFor="gm-amount" className={labelClass}>Amount</Label>
        <Input id="gm-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-12 font-mono text-body font-extrabold" placeholder="0.00" autoFocus />
        {mode === 'add' && p.perMonth > 0 && <p className="text-label tracking-normal text-muted-foreground">Filled in with this month&apos;s amount to stay on track.</p>}
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className={field}>
          <Label htmlFor="gm-date" className={labelClass}>Date</Label>
          <Input id="gm-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-10" />
        </div>
        <div className={field}>
          <Label htmlFor="gm-note" className={labelClass}>Note</Label>
          <Input id="gm-note" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} className="h-10" placeholder="Optional" />
        </div>
      </div>
      {error && <p role="alert" className="text-down">{error}</p>}
      <DialogFooter>
        <Button type="submit" className="h-10 bg-accent px-6 text-body font-semibold text-ink hover:bg-accent/90">{mode === 'add' ? 'Add money' : 'Take out'}</Button>
      </DialogFooter>
    </form>
  )
}

export function GoalMoneyDialog({ open, goal, mode, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-body font-extrabold">{mode === 'add' ? 'Add to' : 'Take from'} {goal?.name}</DialogTitle>
          <DialogDescription>
            This sets money aside for the goal. It doesn&apos;t move money between accounts: record a transfer too if you moved it to a savings account.
          </DialogDescription>
        </DialogHeader>
        {open && goal && <MoneyForm key={`${goal.id}|${mode}`} goal={goal} mode={mode} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

/* ------------------------------------------------------------------ goal row (shared with the dashboard) */

/** "₱4,200/month to reach it by Jun 2027" / "Reached" / "Past its date: ₱X to go". */
export function GoalLine({ goal, p }) {
  if (p.done) return <p className="flex items-center gap-1 text-label font-extrabold tracking-normal text-up"><Trophy className="size-3" aria-hidden="true" /> Reached</p>
  if (!goal.targetDate) return <p className="text-label tracking-normal text-muted-foreground">{formatShortMoney(p.left)} to go</p>
  if (p.late) return <p className="flex items-center gap-1 text-label font-extrabold tracking-normal text-down"><TriangleAlert className="size-3" aria-hidden="true" /> {formatDate(goal.targetDate)} has passed · {formatShortMoney(p.left)} to go</p>
  return (
    <p className="text-label tracking-normal text-muted-foreground">
      <span className="font-mono font-extrabold text-foreground">{formatShortMoney(p.perMonth)}</span>/month to reach it by {formatDate(goal.targetDate)}
    </p>
  )
}

export function GoalRow({ goal, today, compact = false, onMoney, onEdit }) {
  const p = goalProgress(goal, today)
  const archived = goal.status === 'archived'
  return (
    <li className={`flex flex-col gap-2 py-4 ${archived ? 'opacity-60' : ''}`}>
      <div className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 truncate font-semibold">{goal.name}</span>
        <span className="shrink-0 font-mono tabular-nums">
          <span className="font-extrabold">{formatBalance(p.saved)}</span>
          <span className="text-muted-foreground"> / {formatShortMoney(goal.target)}</span>
        </span>
      </div>
      <ProgressBar ratio={p.ratio} tone={archived ? 'muted' : 'up'} label={`${goal.name}: ${Math.round(p.ratio * 100)}% saved`} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <GoalLine goal={goal} p={p} />
        {!compact && !archived && (
          <span className="flex gap-2">
            {p.saved > 0 && (
              <Button variant="ghost" className="h-10" onClick={() => onMoney(goal, 'take')}>
                <Minus className="size-4" aria-hidden="true" /> Take out
              </Button>
            )}
            {!p.done && (
              <Button variant="outline" className="h-10" onClick={() => onMoney(goal, 'add')}>
                <Plus className="size-4" aria-hidden="true" /> Add money
              </Button>
            )}
            <Button variant="ghost" size="icon" className="size-10" aria-label={`Edit ${goal.name}`} onClick={() => onEdit(goal)}>
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
          </span>
        )}
        {!compact && archived && (
          <Button variant="ghost" className="h-10" onClick={() => onEdit(goal)}>Edit</Button>
        )}
      </div>
      {!compact && goal.log?.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-label font-extrabold text-muted-foreground uppercase hover:text-foreground">History ({goal.log.length})</summary>
          <ul className="mt-2 flex flex-col gap-1">
            {[...goal.log].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12).map((e) => (
              <li key={e.id} className="flex justify-between gap-4 text-label tracking-normal">
                <span className="min-w-0 truncate text-muted-foreground">{formatDate(e.date)}{e.note ? ` · ${e.note}` : ''}</span>
                <span className={`shrink-0 font-mono font-extrabold tabular-nums ${e.amount < 0 ? 'text-down' : 'text-up'}`}>{formatSigned(e.amount)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

/* ------------------------------------------------------------------ panel */

export function GoalsPanel() {
  const { status, goals, accountById } = useData()
  const [dialog, setDialog] = useState({ open: false, goal: null })
  const [money, setMoney] = useState({ open: false, goalId: null, mode: 'add' })
  const today = todayISO()

  if (status !== 'ready') {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24 w-full md:w-96" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  }

  const live = goals.filter((g) => g.status !== 'archived').sort((a, b) => Number(a.status === 'achieved') - Number(b.status === 'achieved') || (a.targetDate ?? '9').localeCompare(b.targetDate ?? '9'))
  const archived = goals.filter((g) => g.status === 'archived')
  const saved = live.reduce((s, g) => s + Math.max(0, g.saved ?? 0), 0)
  const target = live.reduce((s, g) => s + g.target, 0)
  const short = shortAccounts(goals, accountById)
  const moneyGoal = goals.find((g) => g.id === money.goalId) // live copy, so the status math is current
  const rowProps = { today, onMoney: (goal, mode) => setMoney({ open: true, goalId: goal.id, mode }), onEdit: (goal) => setDialog({ open: true, goal }) }

  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {live.length ? (
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-muted-foreground">Saved toward {live.length} goal{live.length === 1 ? '' : 's'}</p>
            <p className="font-mono text-figure font-extrabold tabular-nums">{formatBalance(saved)}</p>
            <p className="font-mono text-muted-foreground tabular-nums">of {formatBalance(target)}</p>
          </div>
        ) : (
          <div className="flex max-w-xl flex-col gap-2">
            <p className="font-display text-display font-extralight">No goals yet</p>
            <p className="text-muted-foreground">Name something you&apos;re saving for, set the amount and, if you like, a date. Each month it tells you how much to put aside.</p>
          </div>
        )}
        <Button className="h-10 bg-accent px-4 text-ink hover:bg-accent/90" onClick={() => setDialog({ open: true, goal: null })}>
          <Plus className="size-4" aria-hidden="true" /> Add goal
        </Button>
      </div>

      {short.length > 0 && (
        <div role="status" className="flex items-start gap-2 rounded-lg border-2 border-down p-4">
          <TriangleAlert className="mt-1 size-4 shrink-0 text-down" aria-hidden="true" />
          <p>
            {short.map(({ account, earmarked }, i) => (
              <span key={account.id}>
                {i > 0 && ' '}
                <span className="font-semibold">{account.name}</span> has <span className="font-mono font-extrabold text-down">{formatBalance(account.balance)}</span>, but its goals count on{' '}
                <span className="font-mono font-extrabold">{formatBalance(earmarked)}</span>.
              </span>
            ))}
          </p>
        </div>
      )}

      {live.length > 0 && (
        <ul className="divide-y border-y">
          {live.map((goal) => <GoalRow key={goal.id} goal={goal} {...rowProps} />)}
        </ul>
      )}

      {archived.length > 0 && (
        <section aria-label="Archived goals" className="flex flex-col gap-2">
          <h3 className="text-label font-extrabold text-muted-foreground uppercase">Archived</h3>
          <ul className="divide-y border-y">
            {archived.map((goal) => <GoalRow key={goal.id} goal={goal} {...rowProps} />)}
          </ul>
        </section>
      )}

      <GoalDialog open={dialog.open} goal={dialog.goal} onOpenChange={(open) => setDialog((s) => ({ ...s, open }))} />
      <GoalMoneyDialog open={money.open} goal={moneyGoal} mode={money.mode} onOpenChange={(open) => setMoney((s) => ({ ...s, open }))} />
    </div>
  )
}
