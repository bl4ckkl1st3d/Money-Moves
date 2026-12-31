// Turns records.csv (DATABASE.md §9b) into a write plan. Pure: no Firestore here, so it's testable
// and the preview harness can use it too.
import { parseCsv } from './csv.js'
import { slug, subId, groupId } from './seed.js'
import { toCentavos } from '../lib/format.js'

const REQUIRED = ['date', 'type', 'amount', 'account']

// Stable 32-bit FNV-1a hash → base36, for idempotent document IDs.
const hash = (s) => {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  return (h >>> 0).toString(36)
}

/**
 * @param text     CSV file contents
 * @param existing { accounts: [{id,name}], categories: [{id,name,parentId,kind}] }
 * @returns { transactions, newAccounts, newCategories, errors, summary }
 */
export function planWalletImport(text, existing, today) {
  const rows = parseCsv(text)
  const errors = []
  if (!rows.length) return { transactions: [], newAccounts: [], newCategories: [], errors: ['The file has no records.'] }
  const missing = REQUIRED.filter((k) => !(k in rows[0]))
  if (missing.length) return { transactions: [], newAccounts: [], newCategories: [], errors: [`Missing column(s): ${missing.join(', ')}`] }

  // ---- accounts: match by name (case-insensitive), create the rest
  const accountByName = new Map(existing.accounts.map((a) => [a.name.toLowerCase(), a.id]))
  const newAccounts = []
  const accountId = (name) => {
    const key = name.toLowerCase()
    if (!accountByName.has(key)) {
      const id = `acc_${slug(name)}`
      accountByName.set(key, id)
      newAccounts.push({ id, name, type: name, openingBalance: 0, openingDate: today, balance: 0, icon: 'wallet', order: existing.accounts.length + newAccounts.length, archived: false })
    }
    return accountByName.get(key)
  }

  // ---- categories: match (group, name) case-insensitively; create what's missing under its group
  const pool = [...existing.categories]
  const newCategories = []
  const same = (x, y) => x.toLowerCase() === y.toLowerCase()
  const create = (cat) => {
    pool.push(cat)
    newCategories.push(cat)
    return cat
  }
  const group = (name, kind) =>
    pool.find((c) => !c.parentId && same(c.name, name)) ??
    create({ id: groupId(name), name, parentId: null, kind, icon: 'tag', order: 9000 + newCategories.length, archived: false })
  const categoryId = (groupName, name, type) => {
    const kind = type === 'income' ? 'income' : 'expense'
    if (!groupName) return (pool.find((c) => same(c.name, name)) ?? group(name, kind)).id
    const g = group(groupName, kind)
    if (same(name, groupName)) return g.id
    const sub =
      pool.find((c) => c.parentId === g.id && same(c.name, name)) ??
      create({ id: subId(g.name, name), name, parentId: g.id, kind: g.kind, icon: g.icon, order: 9000 + newCategories.length, archived: false })
    return sub.id
  }

  // ---- records
  const seen = new Map()
  const transactions = []
  rows.forEach((r, i) => {
    const line = i + 2
    const type = r.type?.toLowerCase()
    const amount = toCentavos(r.amount)
    if (!['income', 'expense', 'transfer'].includes(type)) return errors.push(`Line ${line}: unknown type "${r.type}"`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) return errors.push(`Line ${line}: bad date "${r.date}"`)
    if (!(amount > 0)) return errors.push(`Line ${line}: bad amount "${r.amount}"`)
    if (!r.account) return errors.push(`Line ${line}: missing account`)
    if (type === 'transfer' && !r.to_account) return errors.push(`Line ${line}: transfer without to_account`)
    if (type !== 'transfer' && !r.category) return errors.push(`Line ${line}: missing category`)

    const tx = {
      type,
      amount,
      date: r.date,
      time: /^\d{2}:\d{2}$/.test(r.time ?? '') ? r.time : null,
      accountId: accountId(r.account),
      toAccountId: type === 'transfer' ? accountId(r.to_account) : null,
      categoryId: type === 'transfer' ? null : categoryId(r.parent_category ?? '', r.category, type),
      note: (r.note ?? '').slice(0, 500),
    }
    // Same content → same ID, so importing the file twice overwrites instead of duplicating.
    const key = [tx.type, tx.amount, tx.date, tx.time, r.account, r.to_account, r.category, tx.note].join('|')
    const n = (seen.get(key) ?? 0) + 1
    seen.set(key, n)
    tx.id = `wallet_${tx.date.replaceAll('-', '')}_${hash(key)}${n > 1 ? `_${n}` : ''}`
    transactions.push(tx)
  })

  const count = (t) => transactions.filter((x) => x.type === t).length
  return {
    transactions,
    newAccounts,
    newCategories,
    errors,
    summary: { total: transactions.length, income: count('income'), expense: count('expense'), transfer: count('transfer') },
  }
}
