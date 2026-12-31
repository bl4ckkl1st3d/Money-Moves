import { useMemo, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { validateTransaction } from '../data/ledger.js'
import { centavosToInput, nowHHMM, toCentavos, todayISO } from '../lib/format.js'
import useData from '../hooks/useData.js'

const labelClass = 'text-label font-extrabold uppercase'
const field = 'flex flex-col gap-2'

export function AccountSelect({ id, value, onChange, accounts, placeholder }) {
  return (
    <Select value={value ?? ''} onValueChange={onChange}>
      <SelectTrigger id={id} className="h-10 w-full text-body data-[size=default]:h-10">
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {accounts.map((a) => (
          <SelectItem key={a.id} value={a.id} className="h-10 text-body">
            {a.name}
            {a.archived ? ' (archived)' : ''}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * Grouped picker: Vehicle › Fuel. Groups matching the record's direction come first; all are allowed
 * unless `onlyKind` is set. `exclude` hides categories (e.g. ones that already have a budget).
 */
export function CategorySelect({ id = 'rec-category', value, onChange, categories, type, onlyKind = null, exclude = null }) {
  const groups = useMemo(() => {
    const shown = (c) => (!c.archived || c.id === value) && !(exclude?.has(c.id) && c.id !== value)
    const tops = categories.filter((c) => !c.parentId && (!c.archived || c.id === value) && (!onlyKind || c.kind === onlyKind))
    const kids = (g) => categories.filter((c) => c.parentId === g.id && shown(c))
    const wanted = type === 'income' ? 'income' : 'expense'
    return [...tops.filter((g) => g.kind === wanted), ...tops.filter((g) => g.kind !== wanted)].map((g) => ({ group: g, items: kids(g), pickable: shown(g) }))
  }, [categories, type, value, onlyKind, exclude])

  return (
    <Select value={value ?? ''} onValueChange={onChange}>
      <SelectTrigger id={id} className="h-10 w-full text-body data-[size=default]:h-10">
        <SelectValue placeholder="Choose a category" />
      </SelectTrigger>
      <SelectContent className="max-h-96">
        {groups.map(({ group, items, pickable }) => (
          <SelectGroup key={group.id}>
            <SelectLabel className="text-label font-extrabold text-muted-foreground uppercase">{group.name}</SelectLabel>
            {pickable && <SelectItem value={group.id} className="h-10 text-body font-semibold">{group.name}</SelectItem>}
            {items.map((c) => (
              <SelectItem key={c.id} value={c.id} className="h-10 pl-6 text-body">{c.name}</SelectItem>
            ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  )
}

function RecordForm({ record, onDone }) {
  const { accounts, categories, addTransaction, updateTransaction, deleteTransaction } = useData()
  const active = accounts.filter((a) => !a.archived || a.id === record?.accountId || a.id === record?.toAccountId)
  const firstAccount = active.find((a) => !a.archived)?.id

  const [form, setForm] = useState(() =>
    record
      ? { ...record, amount: centavosToInput(record.amount), time: record.time ?? '', note: record.note ?? '' }
      : { type: 'expense', amount: '', accountId: firstAccount, toAccountId: null, categoryId: null, date: todayISO(), time: nowHHMM(), note: '' },
  )
  const [error, setError] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const draft = { ...form, amount: toCentavos(form.amount), time: form.time || null }
  const isTransfer = form.type === 'transfer'

  const submit = (e) => {
    e.preventDefault()
    const problem = validateTransaction(draft)
    if (problem) return setError(problem)
    // The local cache updates at once; the server write finishes in the background (and works offline).
    const write = record ? updateTransaction(record, draft) : addTransaction(draft)
    write.catch((err) => toast.error(`Couldn't save: ${err.message}`))
    toast.success(record ? 'Record updated' : isTransfer ? 'Transfer recorded' : form.type === 'income' ? 'Income recorded' : 'Expense recorded')
    onDone()
  }

  const remove = () => {
    deleteTransaction(record).catch((err) => toast.error(`Couldn't delete: ${err.message}`))
    toast.success('Record deleted')
    onDone()
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-6 overflow-y-auto px-6 pb-6">
      <Tabs value={form.type} onValueChange={(type) => set({ type, ...(type === 'transfer' ? { categoryId: null } : { toAccountId: null }) })}>
        <TabsList className="h-10 w-full">
          <TabsTrigger value="expense" className="text-body">Expense</TabsTrigger>
          <TabsTrigger value="income" className="text-body">Income</TabsTrigger>
          <TabsTrigger value="transfer" className="text-body">Transfer</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className={field}>
        <Label htmlFor="rec-amount" className={labelClass}>Amount</Label>
        <Input
          id="rec-amount"
          inputMode="decimal"
          required
          autoFocus={!record}
          value={form.amount}
          onChange={(e) => set({ amount: e.target.value })}
          className="h-12 font-mono text-body font-extrabold"
          placeholder="0.00"
        />
      </div>

      {isTransfer ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
          <div className={field}>
            <Label htmlFor="rec-from" className={labelClass}>From</Label>
            <AccountSelect id="rec-from" value={form.accountId} onChange={(accountId) => set({ accountId })} accounts={active} placeholder="Account" />
          </div>
          <ArrowRight className="mb-2 size-6 text-muted-foreground" aria-hidden="true" />
          <div className={field}>
            <Label htmlFor="rec-to" className={labelClass}>To</Label>
            <AccountSelect id="rec-to" value={form.toAccountId} onChange={(toAccountId) => set({ toAccountId })} accounts={active.filter((a) => a.id !== form.accountId)} placeholder="Account" />
          </div>
        </div>
      ) : (
        <>
          <div className={field}>
            <Label htmlFor="rec-account" className={labelClass}>Account</Label>
            <AccountSelect id="rec-account" value={form.accountId} onChange={(accountId) => set({ accountId })} accounts={active} placeholder="Account" />
          </div>
          <div className={field}>
            <Label htmlFor="rec-category" className={labelClass}>Category</Label>
            <CategorySelect value={form.categoryId} onChange={(categoryId) => set({ categoryId })} categories={categories} type={form.type} />
          </div>
        </>
      )}

      {isTransfer && active.filter((a) => !a.archived).length < 2 && (
        <p className="text-muted-foreground">Transfers need two accounts. Add another account from the dashboard first.</p>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div className={field}>
          <Label htmlFor="rec-date" className={labelClass}>Date</Label>
          <Input id="rec-date" type="date" required value={form.date} onChange={(e) => set({ date: e.target.value })} className="h-10" />
        </div>
        <div className={field}>
          <Label htmlFor="rec-time" className={labelClass}>Time</Label>
          <Input id="rec-time" type="time" value={form.time} onChange={(e) => set({ time: e.target.value })} className="h-10" />
        </div>
      </div>

      <div className={field}>
        <Label htmlFor="rec-note" className={labelClass}>Note</Label>
        <Input id="rec-note" value={form.note} maxLength={500} onChange={(e) => set({ note: e.target.value })} className="h-10" placeholder="Optional" />
      </div>

      {error && <p role="alert" className="text-down">{error}</p>}

      <div className="mt-auto flex flex-col gap-2">
        <Button type="submit" className="h-12 bg-accent text-body font-semibold text-ink hover:bg-accent/90">
          {record ? 'Save changes' : 'Save record'}
        </Button>
        {record &&
          (confirmDelete ? (
            <div className="flex gap-2">
              <Button type="button" variant="outline" className="h-10 flex-1" onClick={() => setConfirmDelete(false)}>Keep it</Button>
              <Button type="button" className="h-10 flex-1 bg-down text-surface hover:bg-down/90" onClick={remove}>Delete record</Button>
            </div>
          ) : (
            <Button type="button" variant="ghost" className="h-10 text-down" onClick={() => setConfirmDelete(true)}>Delete…</Button>
          ))}
      </div>
    </form>
  )
}

/** Add (record = null) or edit/delete one income, expense or transfer. */
export default function RecordSheet({ open, record, onOpenChange }) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="p-6">
          <SheetTitle className="font-display text-display font-extralight">{record ? 'Edit record' : 'Record'}</SheetTitle>
          <SheetDescription className="text-body">
            {record ? 'Change or delete this record.' : 'Money in, money out, or moved between your accounts.'}
          </SheetDescription>
        </SheetHeader>
        {open && <RecordForm key={record?.id ?? 'new'} record={record} onDone={() => onOpenChange(false)} />}
      </SheetContent>
    </Sheet>
  )
}
