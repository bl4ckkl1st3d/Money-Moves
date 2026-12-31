import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ACCOUNT_TYPE_SUGGESTIONS } from '../config.js'
import { centavosToInput, formatBalance, toCentavos } from '../lib/format.js'
import useData from '../hooks/useData.js'

const labelClass = 'text-label font-extrabold uppercase'

function AccountForm({ account, onDone }) {
  const { accounts, createAccount, updateAccount } = useData()
  const [name, setName] = useState(account?.name ?? '')
  const [type, setType] = useState(account?.type ?? '')
  const [opening, setOpening] = useState(account ? centavosToInput(account.openingBalance ?? 0) : '0.00')
  const [error, setError] = useState(null)

  const activeCount = accounts.filter((a) => !a.archived).length
  const canArchive = account && !account.archived && activeCount > 1

  const save = (e) => {
    e.preventDefault()
    const openingBalance = toCentavos(opening || '0')
    if (!name.trim()) return setError('Give the account a name.')
    if (name.trim().length > 40) return setError('Name is too long (40 characters max).')
    if (type.trim().length > 30) return setError('Type is too long (30 characters max).')
    if (!Number.isFinite(openingBalance)) return setError('Opening balance must be an amount like 1500 or -250.50.')

    // Writes apply to the local cache immediately; don't block the UI on the server (works offline).
    const write = account
      ? updateAccount(account, { name, type, openingBalance })
      : createAccount({ name, type, openingBalance })
    write.catch((err) => toast.error(`Couldn't save the account: ${err.message}`))
    toast.success(account ? 'Account updated' : 'Account added')
    onDone()
  }

  const archive = () => {
    updateAccount(account, { archived: true }).catch((err) => toast.error(`Couldn't archive: ${err.message}`))
    toast.success(`${account.name} archived`)
    onDone()
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Label htmlFor="acc-name" className={labelClass}>Name</Label>
        <Input id="acc-name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} className="h-10" placeholder="e.g. GCash, BPI Savings" autoFocus />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="acc-type" className={labelClass}>Type</Label>
        <Input id="acc-type" value={type} maxLength={30} list="acc-type-suggestions" onChange={(e) => setType(e.target.value)} className="h-10" placeholder="Cash, Bank, E-wallet… or your own" />
        <datalist id="acc-type-suggestions">
          {ACCOUNT_TYPE_SUGGESTIONS.map((t) => <option key={t} value={t} />)}
        </datalist>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="acc-opening" className={labelClass}>Opening balance</Label>
        <Input id="acc-opening" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} className="h-10 font-mono" />
        <p className="text-label tracking-normal text-muted-foreground">
          What was in the account before your first record. Negative for money owed (credit cards).
          {account && <> Current balance: <span className="font-mono">{formatBalance(account.balance)}</span>.</>}
        </p>
      </div>
      {error && <p role="alert" className="text-down">{error}</p>}
      <DialogFooter className="gap-2 sm:justify-between">
        {account ? (
          <Button type="button" variant="ghost" className="h-10" disabled={!canArchive} onClick={archive} title={canArchive ? '' : 'At least one account must stay active'}>
            Archive account
          </Button>
        ) : <span />}
        <Button type="submit" className="h-10 bg-accent px-6 text-body font-semibold text-ink hover:bg-accent/90">
          {account ? 'Save' : 'Add account'}
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Create (account = null) or edit an account. */
export default function AccountDialog({ open, account, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-body font-extrabold">{account ? 'Edit account' : 'New account'}</DialogTitle>
          <DialogDescription>{account ? 'Rename it, change its type or fix its opening balance.' : 'Add a wallet, bank, e-wallet or card.'}</DialogDescription>
        </DialogHeader>
        {open && <AccountForm key={account?.id ?? 'new'} account={account} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}
