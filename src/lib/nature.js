// "Nature of spending" card: expenses per month split into Must / Need / Want, and the top categories.
// Pure; all money in centavos.
import { addDays, addMonths, endOfMonth, format, startOfMonth, startOfYear, subMonths } from 'date-fns'
import { categoryColor, natureOf } from '../data/seed.js'
import { toISO } from './period.js'

export const NATURE_RANGES = {
  '3m': { label: 'Last 3 months', short: '3 months', months: 3 },
  '6m': { label: 'Last 6 months', short: '6 months', months: 6 },
  '12m': { label: 'Last 12 months', short: '12 months', months: 12 },
  ytd: { label: 'This year', short: 'This year', months: null },
}

/**
 * The months a range covers, oldest first, ending with the current month. "Last N months" is a
 * rolling window ending today (as Wallet does: on Dec 31, "last 6 months" = Jul 1 – Dec 31);
 * the first month's `start` is clamped to the window.
 */
export function rangeMonths(rangeKey, today = new Date()) {
  const r = NATURE_RANGES[rangeKey] ?? NATURE_RANGES['6m']
  const from = r.months ? addDays(subMonths(today, r.months), 1) : startOfYear(today)
  const out = []
  for (let m = startOfMonth(from); m <= today; m = addMonths(m, 1)) {
    out.push({
      key: format(m, 'yyyy-MM'),
      start: toISO(m < from ? from : m),
      end: toISO(endOfMonth(m)),
      label: format(m, 'MMM yyyy'),
      short: format(m, 'MMM'),
    })
  }
  return out
}

/**
 * @param txs          transactions dated >= months[0].start
 * @param months       from rangeMonths()
 * @param accountIds   accounts in view (Set/array) or null for all
 * @param only         'all' | 'must' | 'need' | 'want' (filters the total and the top list)
 */
export function natureStats(txs, { months, accountIds = null, categoryById, only = 'all' }) {
  const inView = accountIds ? new Set(accountIds) : null
  const end = months[months.length - 1].end
  const expenses = txs.filter((t) => t.type === 'expense' && t.date >= months[0].start && t.date <= end && (!inView || inView.has(t.accountId)))

  const byMonth = months.map((m) => ({ key: m.key, label: m.label, short: m.short, must: 0, need: 0, want: 0 }))
  const index = new Map(byMonth.map((m, i) => [m.key, i]))
  const cats = new Map()
  let total = 0

  for (const t of expenses) {
    const c = categoryById.get(t.categoryId)
    if (c?.kind === 'income') continue // e.g. a negative "Gifts" entry: not spending (matches Wallet's total)
    const nature = natureOf(c, categoryById)
    byMonth[index.get(t.date.slice(0, 7))][nature] += t.amount
    if (only !== 'all' && nature !== only) continue
    total += t.amount
    const group = c?.parentId ? categoryById.get(c.parentId) : c
    const id = c?.id ?? 'unknown'
    const row = cats.get(id) ?? {
      id,
      // A record filed on the group itself reads like Wallet: "General - Food & Drinks".
      name: !c ? 'Unknown' : c.parentId ? c.name : `General - ${c.name}`,
      color: categoryColor(group?.name ?? 'Unknown', Math.floor((group?.order ?? 0) / 100)),
      nature,
      amount: 0,
    }
    row.amount += t.amount
    cats.set(id, row)
  }

  return { total, byMonth, top: [...cats.values()].sort((a, b) => b.amount - a.amount) }
}
