import { useMemo, useState } from 'react'
import { ArrowRight, Check, Pause, Plus, Repeat, SkipForward } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import CategoryIcon from '../CategoryIcon.jsx'
import { AccountSelect, CategorySelect } from '../RecordSheet.jsx'
import useData from '../../hooks/useData.js'
import { ruleFields } from '../../data/plans.js'
import { useDueActions } from '../../hooks/usePlans.js'
import { centavosToInput, formatBalance, formatDate, formatSigned, parseISODate, toCentavos, todayISO } from '../../lib/format.js'
import { FREQS, describeRule, monthlyAmount, upcoming } from '../../lib/recurring.js'

const labelClass = 'text-label font-extrabold uppercase'
const field = 'flex flex-col gap-2'

const dayLabel = (iso, today) => {
  if (iso === today) return 'Today'
  const diff = Math.round((parseISODate(iso) - parseISODate(today)) / 86400000)
  if (diff === 1) return 'Tomorrow'
  if (diff < 0) return `${-diff} day${diff === -1 ? '' : 's'} overdue`
  return parseISODate(iso).toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric' })
}

const amountTone = (type) => (type === 'income' ? 'text-up' : type === 'expense' ? 'text-down' : '')

/* ------------------------------------------------------------------ rule form */

function RuleForm({ rule, onDone }) {
  const { accounts, categories, saveRule, deleteRule } = useData()
  const today = todayISO()
  const active = accounts.filter((a) => !a.archived || a.id === rule?.template.accountId || a.id === rule?.template.toAccountId)
  const [form, setForm] = useState(() =>
    rule
      ? { ...rule.template, amount: centavosToInput(rule.template.amount), freq: rule.freq, interval: String(rule.interval), startDate: rule.startDate, endDate: rule.endDate ?? '', autoPost: rule.autoPost, active: rule.active }
      : { type: 'expense', amount: '', accountId: active.find((a) => !a.archived)?.id, toAccountId: null, categoryId: null, note: '', freq: 'monthly', interval: '1', startDate: today, endDate: '', autoPost: true, active: true },
  )
  const [error, setError] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))
  const isTransfer = form.type === 'transfer'

  const fields = () => ({
    template: { type: form.type, amount: toCentavos(form.amount), accountId: form.accountId, toAccountId: form.toAccountId, categoryId: form.categoryId, note: form.note },
    freq: form.freq,
    interval: Number(form.interval),
    startDate: form.startDate,
    endDate: form.endDate || null,
    autoPost: form.autoPost,
    active: form.active,
  })

  let preview = null
  try {
    const r = ruleFields(fields(), today)
    preview = { text: describeRule(r), next: r.nextDate }
  } catch {
    /* incomplete form: no preview yet */
  }

  const submit = (e) => {
    e.preventDefault()
    const f = fields()
    try {
      ruleFields(f, today)
    } catch (err) {
      return setError(err.message)
    }
    saveRule(rule, f).catch((err) => toast.error(`Couldn't save: ${err.message}`))
    toast.success(rule ? 'Recurring record updated' : 'Recurring record added')
    onDone()
  }
  const remove = () => {
    deleteRule(rule).catch((err) => toast.error(`Couldn't delete: ${err.message}`))
    toast.success('Recurring record deleted. Records it already added stay.')
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 pb-6">
      <Tabs value={form.type} onValueChange={(type) => set({ type, ...(type === 'transfer' ? { categoryId: null } : { toAccountId: null }) })}>
        <TabsList className="h-10 w-full">
          <TabsTrigger value="expense" className="text-body">Bill</TabsTrigger>
          <TabsTrigger value="income" className="text-body">Income</TabsTrigger>
          <TabsTrigger value="transfer" className="text-body">Transfer</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className={field}>
        <Label htmlFor="rule-name" className={labelClass}>Name</Label>
        <Input id="rule-name" value={form.note} maxLength={500} onChange={(e) => set({ note: e.target.value })} className="h-10" placeholder={form.type === 'income' ? 'e.g. Salary' : form.type === 'transfer' ? 'e.g. Savings top-up' : 'e.g. Rent, Netflix, Meralco'} autoFocus={!rule} />
        <p className="text-label tracking-normal text-muted-foreground">Used as the note on every record it adds.</p>
      </div>

      <div className={field}>
        <Label htmlFor="rule-amount" className={labelClass}>Amount</Label>
        <Input id="rule-amount" inputMode="decimal" value={form.amount} onChange={(e) => set({ amount: e.target.value })} className="h-12 font-mono text-body font-extrabold" placeholder="0.00" />
        <p className="text-label tracking-normal text-muted-foreground">For bills that change (like electricity), use a typical amount and fix each record when it comes.</p>
      </div>

      {isTransfer ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div className={field}>
            <Label htmlFor="rule-from" className={labelClass}>From</Label>
            <AccountSelect id="rule-from" value={form.accountId} onChange={(accountId) => set({ accountId })} accounts={active} placeholder="Account" />
          </div>
          <ArrowRight className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
          <div className={field}>
            <Label htmlFor="rule-to" className={labelClass}>To</Label>
            <AccountSelect id="rule-to" value={form.toAccountId} onChange={(toAccountId) => set({ toAccountId })} accounts={active.filter((a) => a.id !== form.accountId)} placeholder="Account" />
          </div>
        </div>
      ) : (
        <>
          <div className={field}>
            <Label htmlFor="rule-account" className={labelClass}>Account</Label>
            <AccountSelect id="rule-account" value={form.accountId} onChange={(accountId) => set({ accountId })} accounts={active} placeholder="Account" />
          </div>
          <div className={field}>
            <Label htmlFor="rule-category" className={labelClass}>Category</Label>
            <CategorySelect id="rule-category" value={form.categoryId} onChange={(categoryId) => set({ categoryId })} categories={categories} type={form.type} />
          </div>
        </>
      )}

      <div className="grid grid-cols-[auto_1fr] items-end gap-4">
        <div className={field}>
          <Label htmlFor="rule-interval" className={labelClass}>Every</Label>
          <Input id="rule-interval" type="number" min={1} max={52} value={form.interval} onChange={(e) => set({ interval: e.target.value })} className="h-10 w-20 font-mono" />
        </div>
        <Select value={form.freq} onValueChange={(freq) => set({ freq })}>
          <SelectTrigger aria-label="Repeats" className="h-10 w-full text-body data-[size=default]:h-10">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FREQS.map((f) => (
              <SelectItem key={f.id} value={f.id} className="h-10 text-body">
                {Number(form.interval) > 1 ? `${f.unit}s` : f.unit}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className={field}>
          <Label htmlFor="rule-start" className={labelClass}>{rule ? 'Repeats from' : 'First date'}</Label>
          <Input id="rule-start" type="date" value={form.startDate} onChange={(e) => set({ startDate: e.target.value })} className="h-10" />
        </div>
        <div className={field}>
          <Label htmlFor="rule-end" className={labelClass}>Until</Label>
          <Input id="rule-end" type="date" value={form.endDate} onChange={(e) => set({ endDate: e.target.value })} className="h-10" />
        </div>
      </div>
      {preview && (
        <p className="-mt-2 text-muted-foreground">
          {preview.text}
          {preview.next ? <>. Next: <span className="font-semibold text-foreground">{formatDate(preview.next)}</span>.</> : '. No dates left before the end date.'}
          {' '}Past dates aren&apos;t added, so your imported records won&apos;t double up.
        </p>
      )}

      <fieldset className={field}>
        <legend className={`${labelClass} mb-2`}>When it&apos;s due</legend>
        <label className="flex min-h-10 items-start gap-4">
          <input type="radio" name="rule-post" checked={form.autoPost} onChange={() => set({ autoPost: true })} className="mt-1 size-4 accent-[var(--up)]" />
          <span><span className="font-semibold">Add it automatically</span><span className="block text-muted-foreground">Best for fixed amounts: rent, subscriptions, salary.</span></span>
        </label>
        <label className="flex min-h-10 items-start gap-4">
          <input type="radio" name="rule-post" checked={!form.autoPost} onChange={() => set({ autoPost: false })} className="mt-1 size-4 accent-[var(--up)]" />
          <span><span className="font-semibold">Ask me first</span><span className="block text-muted-foreground">Shows as due; you confirm or skip it.</span></span>
        </label>
      </fieldset>

      {rule && (
        <label className="flex min-h-10 items-center gap-4">
          <input type="checkbox" checked={!form.active} onChange={(e) => set({ active: !e.target.checked })} className="size-4 accent-[var(--up)]" />
          <span className="font-semibold">Paused</span>
        </label>
      )}

      {error && <p role="alert" className="text-down">{error}</p>}

      <div className="mt-auto flex flex-col gap-2">
        <Button type="submit" className="h-12 bg-accent text-body font-semibold text-ink hover:bg-accent/90">{rule ? 'Save changes' : 'Save recurring record'}</Button>
        {rule &&
          (confirmDelete ? (
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-10 flex-1" onClick={() => setConfirmDelete(false)}>Keep it</Button>
              <Button type="button" className="h-10 flex-1 bg-down text-surface hover:bg-down/90" onClick={remove}>Delete</Button>
            </div>
          ) : (
            <Button type="button" variant="ghost" className="h-10 text-down" onClick={() => setConfirmDelete(true)}>Delete…</Button>
          ))}
      </div>
    </form>
  )
}

export function RuleSheet({ open, rule, onOpenChange }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="p-6">
          <SheetTitle className="font-display text-display font-extralight">{rule ? 'Edit recurring' : 'Recurring'}</SheetTitle>
          <SheetDescription className="text-body">A bill, subscription or income that repeats.</SheetDescription>
        </SheetHeader>
        {open && <RuleForm key={rule?.id ?? 'new'} rule={rule} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ upcoming list (shared with the dashboard) */

export function UpcomingRow({ item, today, categoryById, accountById, onEdit, actions }) {
  const { rule, date } = item
  const t = rule.template
  const due = date <= today && !rule.autoPost
  const account = t.type === 'transfer' ? `${accountById.get(t.accountId)?.name ?? '?'} → ${accountById.get(t.toAccountId)?.name ?? '?'}` : accountById.get(t.accountId)?.name
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-4">
      <button type="button" onClick={() => onEdit?.(rule)} className="flex min-w-0 flex-1 basis-56 items-center gap-4 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <CategoryIcon record={t} categoryById={categoryById} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{t.note}</span>
          <span className={`block truncate text-label tracking-normal ${due && date < today ? 'font-extrabold text-down' : 'text-muted-foreground'}`}>
            {dayLabel(date, today)} · {account}
            {!rule.autoPost && !due && ' · asks first'}
          </span>
        </span>
        <span className={`shrink-0 font-mono font-extrabold tabular-nums ${amountTone(t.type)}`}>{formatSigned(t.amount, t.type)}</span>
      </button>
      {due && actions && (
        <span className="flex w-full justify-end gap-2 sm:w-auto">
          <Button variant="ghost" className="h-10" onClick={() => actions.skip(rule, date)}>
            <SkipForward className="size-4" aria-hidden="true" /> Skip
          </Button>
          <Button className="h-10 bg-accent px-4 text-ink hover:bg-accent/90" onClick={() => actions.confirm(rule, date)}>
            <Check className="size-4" aria-hidden="true" /> Add
          </Button>
        </span>
      )}
    </li>
  )
}

/* ------------------------------------------------------------------ panel */

export function RecurringPanel() {
  const { status, recurring, categoryById, accountById } = useData()
  const [sheet, setSheet] = useState({ open: false, rule: null })
  const actions = useDueActions()
  const today = todayISO()
  const edit = (rule) => setSheet({ open: true, rule })

  const items = useMemo(() => upcoming(recurring, today, 30), [recurring, today])
  const due = items.filter((i) => i.date <= today && !i.rule.autoPost)
  const next = items.filter((i) => !(i.date <= today && !i.rule.autoPost))
  const rules = useMemo(() => [...recurring].sort((a, b) => Number(b.active) - Number(a.active) || (a.template.note < b.template.note ? -1 : 1)), [recurring])
  const monthly = useMemo(() => {
    const live = recurring.filter((r) => r.active)
    const inc = live.reduce((s, r) => s + Math.max(0, monthlyAmount(r)), 0)
    const out = live.reduce((s, r) => s + Math.min(0, monthlyAmount(r)), 0)
    return { inc, out, net: inc + out }
  }, [recurring])

  if (status !== 'ready') {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <Skeleton className="h-24 w-full md:w-96" />
        <Skeleton className="h-16 w-full" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {recurring.length ? (
          <dl className="grid grid-cols-[auto_auto] gap-x-8 gap-y-1">
            <dt className="text-muted-foreground">Fixed income</dt>
            <dd className="text-right font-mono font-extrabold text-up tabular-nums">{formatSigned(monthly.inc)}/mo</dd>
            <dt className="text-muted-foreground">Fixed bills</dt>
            <dd className="text-right font-mono font-extrabold text-down tabular-nums">{formatSigned(monthly.out)}/mo</dd>
            <dt className="border-t pt-1 font-semibold">Left after fixed costs</dt>
            <dd className={`border-t pt-1 text-right font-mono font-extrabold tabular-nums ${monthly.net < 0 ? 'text-down' : ''}`}>{formatBalance(monthly.net)}/mo</dd>
          </dl>
        ) : (
          <div className="flex max-w-xl flex-col gap-2">
            <p className="font-display text-display font-extralight">Nothing repeats yet</p>
            <p className="text-muted-foreground">Add rent, subscriptions, bills or your salary once. They&apos;re added to your records on the day, or wait for you to confirm.</p>
          </div>
        )}
        <Button className="h-10 bg-accent px-4 text-ink hover:bg-accent/90" onClick={() => edit(null)}>
          <Plus className="size-4" aria-hidden="true" /> Add recurring
        </Button>
      </div>

      {due.length > 0 && (
        <section aria-label="Due" className="flex flex-col gap-2">
          <h3 className="text-label font-extrabold text-down uppercase">Due · confirm or skip</h3>
          <ul className="divide-y border-y">
            {due.map((item) => (
              <UpcomingRow key={`${item.rule.id}|${item.date}`} item={item} today={today} categoryById={categoryById} accountById={accountById} onEdit={edit} actions={actions} />
            ))}
          </ul>
        </section>
      )}

      {recurring.length > 0 && (
        <section aria-label="Next 30 days" className="flex flex-col gap-2">
          <h3 className="text-label font-extrabold text-muted-foreground uppercase">Next 30 days</h3>
          {next.length ? (
            <ul className="divide-y border-y">
              {next.map((item) => (
                <UpcomingRow key={`${item.rule.id}|${item.date}`} item={item} today={today} categoryById={categoryById} accountById={accountById} onEdit={edit} />
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Nothing in the next 30 days.</p>
          )}
        </section>
      )}

      {rules.length > 0 && (
        <section aria-label="All recurring records" className="flex flex-col gap-2">
          <h3 className="text-label font-extrabold text-muted-foreground uppercase">All recurring</h3>
          <ul className="divide-y border-y">
            {rules.map((rule) => (
              <li key={rule.id}>
                <button type="button" onClick={() => edit(rule)} className={`flex w-full items-center gap-4 py-4 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring ${rule.active ? '' : 'opacity-60'}`}>
                  <CategoryIcon record={rule.template} categoryById={categoryById} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{rule.template.note}</span>
                    <span className="flex items-center gap-1 truncate text-label tracking-normal text-muted-foreground">
                      {rule.active ? <Repeat className="size-3 shrink-0" aria-hidden="true" /> : <Pause className="size-3 shrink-0" aria-hidden="true" />}
                      {rule.active ? describeRule(rule) : rule.nextDate ? 'Paused' : 'Ended'}
                      {rule.active && rule.nextDate && ` · next ${formatDate(rule.nextDate)}`}
                      {rule.active && !rule.autoPost && ' · asks first'}
                    </span>
                  </span>
                  <span className={`shrink-0 font-mono font-extrabold tabular-nums ${amountTone(rule.template.type)}`}>{formatSigned(rule.template.amount, rule.template.type)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <RuleSheet open={sheet.open} rule={sheet.rule} onOpenChange={(open) => setSheet((s) => ({ ...s, open }))} />
    </div>
  )
}
