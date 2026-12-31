import { useState } from 'react'
import { Download, FlaskConical, RotateCcw, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import useData from '../hooks/useData.js'
import { recordsToCsv } from '../data/exportCsv.js'
import { todayISO } from '../lib/format.js'

const panel = 'flex flex-col gap-6 rounded-lg border bg-surface p-6'
const title = 'font-display text-body font-extrabold'

function ImportPanel() {
  const { planImport, applyImport } = useData()
  const [plan, setPlan] = useState(null)
  const [busy, setBusy] = useState(false)
  const [inputKey, setInputKey] = useState(0)

  const pick = async (e) => {
    const file = e.target.files?.[0]
    if (file) setPlan(planImport(await file.text()))
  }

  const run = async () => {
    setBusy(true)
    try {
      const result = await applyImport(plan)
      toast.success(`Imported ${plan.summary.total} records. Balances recalculated across ${result.accounts} accounts.`)
      setPlan(null)
      setInputKey((k) => k + 1)
    } catch (err) {
      console.error(err)
      toast.error(`Import failed: ${err.message}. Nothing is duplicated if you try again.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={panel} aria-labelledby="import-title">
      <div className="flex items-start gap-4">
        <Upload className="mt-1 size-6 shrink-0 text-up" aria-hidden="true" />
        <div>
          <h2 id="import-title" className={title}>Import records (CSV)</h2>
          <p className="text-muted-foreground">
            Use the <span className="font-mono">records.csv</span> made from your Wallet export, or a backup exported below.
            Importing the same file again updates those records instead of duplicating them.
          </p>
        </div>
      </div>

      <Input key={inputKey} type="file" accept=".csv,text/csv" onChange={pick} disabled={busy} className="h-10" aria-label="CSV file" />

      {plan && (
        <div className="flex flex-col gap-4" aria-live="polite">
          {plan.summary && (
            <ul className="divide-y rounded-md border">
              {[
                ['Records', plan.summary.total],
                ['Expenses', plan.summary.expense],
                ['Income', plan.summary.income],
                ['Transfers', plan.summary.transfer],
              ].map(([k, v]) => (
                <li key={k} className="flex h-10 items-center justify-between px-4">
                  <span>{k}</span>
                  <span className="font-mono font-extrabold tabular-nums">{v}</span>
                </li>
              ))}
            </ul>
          )}
          {plan.newAccounts.length > 0 && <p className="text-muted-foreground">New accounts: {plan.newAccounts.map((a) => a.name).join(', ')}</p>}
          {plan.newCategories.length > 0 && <p className="text-muted-foreground">New categories: {plan.newCategories.map((c) => c.name).join(', ')}</p>}
          {plan.errors.length > 0 && (
            <div role="alert" className="text-down">
              <p>{plan.errors.length} line(s) will be skipped:</p>
              <ul className="list-disc pl-6">{plan.errors.slice(0, 5).map((e) => <li key={e}>{e}</li>)}</ul>
            </div>
          )}
          <Button
            onClick={run}
            disabled={busy || !plan.transactions.length}
            className="h-10 self-start bg-accent px-6 text-body font-semibold text-ink hover:bg-accent/90"
          >
            {busy ? 'Importing…' : `Import ${plan.summary?.total ?? 0} records`}
          </Button>
        </div>
      )}
    </section>
  )
}

function ExportPanel() {
  const { subscribeTransactions, accountById, categoryById } = useData()
  const [busy, setBusy] = useState(false)

  const exportAll = () => {
    setBusy(true)
    const stop = subscribeTransactions(
      '0000-01-01',
      (all) => {
        stop?.()
        const blob = new Blob([recordsToCsv(all, accountById, categoryById)], { type: 'text/csv;charset=utf-8' })
        const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `money-moves-records-${todayISO()}.csv` })
        a.click()
        URL.revokeObjectURL(a.href)
        toast.success(`Exported ${all.length} records`)
        setBusy(false)
      },
      (err) => {
        toast.error(`Export failed: ${err.message}`)
        setBusy(false)
      },
    )
  }

  return (
    <section className={panel} aria-labelledby="export-title">
      <div className="flex items-start gap-4">
        <Download className="mt-1 size-6 shrink-0 text-up" aria-hidden="true" />
        <div>
          <h2 id="export-title" className={title}>Export / back up (CSV)</h2>
          <p className="text-muted-foreground">Every record, in the same format the importer reads, so you can restore it here or open it in Excel.</p>
        </div>
      </div>
      <Button variant="outline" onClick={exportAll} disabled={busy} className="h-10 self-start px-6">
        <Download className="size-4" /> {busy ? 'Exporting…' : 'Export all records'}
      </Button>
    </section>
  )
}

function TestModePanel() {
  const { resetAll } = useData()
  const [confirm, setConfirm] = useState(false)
  return (
    <section className={`${panel} border-dashed`} aria-labelledby="test-title">
      <div className="flex items-start gap-4">
        <FlaskConical className="mt-1 size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
        <div>
          <h2 id="test-title" className={title}>Testing mode: saved in this browser only</h2>
          <p className="text-muted-foreground">
            Firestore is switched off. Set <span className="font-mono">VITE_DATA_BACKEND=firestore</span> in <span className="font-mono">.env.local</span> to turn it back on.
            Records stay on this device and browser. Clearing site data erases them, so export a backup first.
          </p>
        </div>
      </div>
      {confirm ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="h-10" onClick={() => setConfirm(false)}>Keep my data</Button>
          <Button
            className="h-10 bg-down text-surface hover:bg-down/90"
            onClick={() => {
              resetAll()
              setConfirm(false)
              toast.success('Local data cleared: one Cash account, default categories')
            }}
          >
            Delete all local data
          </Button>
        </div>
      ) : (
        <Button variant="ghost" className="h-10 self-start text-down" onClick={() => setConfirm(true)}>
          <RotateCcw className="size-4" /> Start over…
        </Button>
      )}
    </section>
  )
}

export default function Imports() {
  const { backend } = useData()
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
      <h1 className="font-display text-display font-extralight">Imports</h1>
      <ImportPanel />
      <ExportPanel />
      {backend !== 'firestore' && <TestModePanel />}
    </div>
  )
}
