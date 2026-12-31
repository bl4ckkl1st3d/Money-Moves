// Records → CSV in the same columns the importer reads (DATABASE.md §9b), so an export can be re-imported.
import { byNewest } from './ledger.js'

const cell = (v) => {
  const s = String(v ?? '')
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export function recordsToCsv(transactions, accountById, categoryById) {
  const header = ['date', 'time', 'type', 'amount', 'account', 'to_account', 'parent_category', 'category', 'note']
  const rows = [...transactions].sort(byNewest).map((t) => {
    const c = categoryById.get(t.categoryId)
    const parent = c?.parentId ? categoryById.get(c.parentId) : c
    return [
      t.date,
      t.time ?? '',
      t.type,
      (t.amount / 100).toFixed(2),
      accountById.get(t.accountId)?.name ?? '',
      t.type === 'transfer' ? (accountById.get(t.toAccountId)?.name ?? '') : '',
      t.type === 'transfer' ? '' : (parent?.name ?? ''),
      t.type === 'transfer' ? '' : (c?.name ?? ''),
      t.note ?? '',
    ]
  })
  // BOM so Excel opens ₱ and accents correctly.
  return '\uFEFF' + [header, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}
