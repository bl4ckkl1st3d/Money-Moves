import { ChevronDown } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

/** Multi-select account filter (checkboxes). `value` is an array of account ids; empty = all accounts. */
export default function AccountFilter({ id, accounts, value, onChange }) {
  const selected = new Set(value)
  const toggle = (accountId, on) => {
    const next = new Set(selected)
    if (on) next.add(accountId)
    else next.delete(accountId)
    onChange([...next])
  }
  const summary =
    value.length === 0 || value.length === accounts.length
      ? 'All accounts'
      : value.length === 1
        ? (accounts.find((a) => a.id === value[0])?.name ?? '1 account')
        : `${value.length} accounts`

  return (
    <Popover>
      <PopoverTrigger
        id={id}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-md border bg-transparent px-3 text-left text-body outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring dark:bg-input/30"
      >
        <span className="truncate">{summary}</span>
        <ChevronDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-56 p-0">
        <div className="flex h-10 items-center justify-between border-b px-4">
          <button type="button" className="text-label font-extrabold text-up uppercase hover:underline" onClick={() => onChange(accounts.map((a) => a.id))}>
            Select all
          </button>
          <button type="button" className="text-label font-extrabold text-muted-foreground uppercase hover:underline disabled:opacity-50" disabled={!value.length} onClick={() => onChange([])}>
            Clear
          </button>
        </div>
        <ul className="max-h-80 overflow-y-auto py-2" aria-label="Accounts">
          {accounts.map((a) => (
            <li key={a.id}>
              <label className="flex h-10 cursor-pointer items-center gap-2 px-4 hover:bg-muted">
                <input type="checkbox" className="size-4 accent-accent" checked={selected.has(a.id)} onChange={(e) => toggle(a.id, e.target.checked)} />
                <span className="truncate">{a.name}{a.archived ? ' (archived)' : ''}</span>
              </label>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
