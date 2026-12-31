// Statistics computed from the transactions of the period on screen (DATABASE.md §3). All money in centavos.
import { balanceEffects, byNewest, netWorthEffect } from '../data/ledger.js'
import { categoryColor } from '../data/seed.js'

const sum = (list) => list.reduce((acc, t) => acc + t.amount, 0)

/** Maps a ratio in [-1, 1] to a gauge position in [0, 1]; no data → middle. */
const ratioToGauge = (r) => (Number.isFinite(r) ? (Math.max(-1, Math.min(1, r)) + 1) / 2 : 0.5)

/** The top-level group a category rolls up to (Fuel → Vehicle). */
export const groupOf = (categoryById, id) => {
  const c = categoryById.get(id)
  return c?.parentId ? (categoryById.get(c.parentId) ?? c) : c
}

/**
 * @param sinceStart     every transaction dated >= period.start (up to today), newest first
 * @param period         from periodFor() / makePeriod()
 * @param currentBalance Σ balance of the accounts in view (stored, includes everything up to now)
 * @param categoryById   Map of categories
 * @param accountIds     accounts in view (Set or array); omit for all accounts
 *
 * With an account filter, income/expenses/categories count only records on those accounts, and the
 * balance (gauge, trend) also moves with transfers in or out of them. A transfer between two
 * accounts that are both in view nets to 0, exactly like the all-accounts view.
 */
export function dashboardStats(sinceStart, period, currentBalance, categoryById, accountIds) {
  const only = accountIds ? new Set(accountIds) : null
  const touches = (t) => !only || only.has(t.accountId) || (t.type === 'transfer' && only.has(t.toAccountId))
  const effect = only
    ? (t) => Object.entries(balanceEffects(t)).reduce((acc, [id, v]) => (only.has(id) ? acc + v : acc), 0)
    : netWorthEffect
  const visible = only ? sinceStart.filter(touches) : sinceStart

  const inPeriod = visible.filter((t) => t.date >= period.start && t.date <= period.end)
  const flows = inPeriod.filter((t) => t.type !== 'transfer')
  const income = sum(flows.filter((t) => t.type === 'income'))
  const expenses = sum(flows.filter((t) => t.type === 'expense'))
  const cashFlow = income - expenses

  // Work backwards from today's stored balance: balance at the end of `iso` = now − net of everything after it.
  const balanceAt = (iso) => visible.reduce((bal, t) => (t.date > iso ? bal - effect(t) : bal), currentBalance)
  const lastDay = period.end < period.todayISO ? period.end : period.todayISO
  const endBalance = balanceAt(lastDay)
  const startBalance = visible.reduce((bal, t) => bal - effect(t), currentBalance) // before period.start
  const change = startBalance === 0 ? null : (endBalance - startBalance) / Math.abs(startBalance)

  const trend = period.buckets.map((b) => ({ tick: b.tick, balance: period.isFuture(b.iso) ? null : balanceAt(b.iso) }))

  const groups = new Map()
  for (const t of flows) {
    if (t.type !== 'expense') continue
    const g = groupOf(categoryById, t.categoryId)
    const key = g?.id ?? 'unknown'
    const entry = groups.get(key) ?? { id: key, category: g?.name ?? 'Unknown', color: categoryColor(g?.name ?? 'Unknown', groups.size), amount: 0 }
    entry.amount += t.amount
    groups.set(key, entry)
  }
  const byCategory = [...groups.values()].sort((a, b) => b.amount - a.amount)

  const spendByDay = {}
  for (const t of flows) if (t.type === 'expense') spendByDay[t.date] = (spendByDay[t.date] ?? 0) + t.amount
  // Income − expenses per day (transfers excluded, like cash flow): + days show green, − days red.
  // Per-day income and expenses (calendar hover card).
  const netByDay = {}
  const dayTotals = {}
  for (const t of flows) {
    netByDay[t.date] = (netByDay[t.date] ?? 0) + (t.type === 'income' ? t.amount : -t.amount)
    const d = (dayTotals[t.date] ??= { income: 0, expense: 0 })
    d[t.type] += t.amount
  }

  return {
    income,
    expenses,
    cashFlow,
    endBalance,
    change,
    trend,
    byCategory,
    spendByDay,
    netByDay,
    dayTotals,
    gauges: {
      balance: ratioToGauge(change ?? (endBalance > 0 ? 1 : endBalance < 0 ? -1 : NaN)),
      cashFlow: ratioToGauge(cashFlow / Math.max(income, expenses)),
      // Spending as a share of income: none spent = green end, all of it (or more) = red end.
      spending: income > 0 ? 1 - Math.min(expenses / income, 1) : expenses > 0 ? 0 : 0.5,
    },
    recent: [...inPeriod].sort(byNewest),
  }
}
