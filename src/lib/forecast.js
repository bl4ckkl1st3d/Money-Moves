// Forecast from history (no recurring rules yet): averages of the last few complete months,
// applied to the accounts in view. All money in centavos. Pure: give it transactions + today.
import { addMonths, differenceInCalendarDays, endOfMonth, format, getDaysInMonth, startOfMonth, subMonths } from 'date-fns'
import { balanceEffects, netWorthEffect } from '../data/ledger.js'
import { categoryColor } from '../data/seed.js'
import { groupOf } from './transactions.js'
import { toISO } from './period.js'

export const LOOKBACK_MONTHS = 6
export const AHEAD_MONTHS = 3

/** First day of the month LOOKBACK_MONTHS before `today`'s month: the read window the page needs. */
export const forecastStart = (today = new Date()) => toISO(startOfMonth(subMonths(today, LOOKBACK_MONTHS)))

/**
 * @param txs          transactions dated >= forecastStart(today), any order
 * @param balance      today's stored balance of the accounts in view
 * @param accountIds   accounts in view (Set/array), or null for all
 * @returns null when there isn't a single complete month of history yet
 */
export function buildForecast(txs, { balance, accountIds = null, categoryById, today = new Date() }) {
  const only = accountIds ? new Set(accountIds) : null
  const effect = only
    ? (t) => Object.entries(balanceEffects(t)).reduce((acc, [id, v]) => (only.has(id) ? acc + v : acc), 0)
    : netWorthEffect
  const visible = only ? txs.filter((t) => only.has(t.accountId) || (t.type === 'transfer' && only.has(t.toAccountId))) : txs
  const flows = visible.filter((t) => t.type !== 'transfer' && (!only || only.has(t.accountId)))

  const todayISO = toISO(today)
  const monthStart = startOfMonth(today)
  const monthStartISO = toISO(monthStart)
  const firstISO = visible.reduce((min, t) => (t.date < min ? t.date : min), todayISO)

  // Complete months in the window that are on/after the first record (empty months before history began don't count).
  const months = []
  for (let i = LOOKBACK_MONTHS; i >= 1; i--) {
    const start = subMonths(monthStart, i)
    const end = endOfMonth(start)
    if (toISO(end) < firstISO) continue
    months.push({ start: toISO(start), end: toISO(end), label: format(start, 'MMM') })
  }
  if (!months.length) return null

  const inRange = (t, a, b) => t.date >= a && t.date <= b
  const sumBy = (list, type) => list.reduce((s, t) => (t.type === type ? s + t.amount : s), 0)
  const n = months.length
  const histFlows = flows.filter((t) => t.date >= months[0].start && t.date < monthStartISO)
  const histAll = visible.filter((t) => t.date >= months[0].start && t.date < monthStartISO)

  const avgIncome = Math.round(sumBy(histFlows, 'income') / n)
  const avgExpense = Math.round(sumBy(histFlows, 'expense') / n)
  // Transfers in/out of the accounts in view (0 for all accounts): part of how the balance moves.
  const avgTransfers = Math.round((histAll.reduce((s, t) => s + effect(t), 0) - (sumBy(histFlows, 'income') - sumBy(histFlows, 'expense'))) / n)

  // This month so far.
  const now = flows.filter((t) => inRange(t, monthStartISO, todayISO))
  const incomeSoFar = sumBy(now, 'income')
  const spentSoFar = sumBy(now, 'expense')
  const dim = getDaysInMonth(today)
  const daysLeft = differenceInCalendarDays(endOfMonth(today), today) // after today
  const dayShare = daysLeft / dim

  // Rest of the month: spending continues at the average daily rate; income only tops up to a normal month
  // (paydays are lumpy, so if it already came in nothing more is expected).
  const expectedSpend = spentSoFar + Math.round(avgExpense * dayShare)
  const expectedIncome = Math.max(incomeSoFar, avgIncome)
  const monthEnd = balance + (expectedIncome - incomeSoFar) - (expectedSpend - spentSoFar) + Math.round(avgTransfers * dayShare)
  const monthlyNet = avgIncome - avgExpense + avgTransfers

  // Chart: actual month-end balances (worked backwards from today), today, then projected month-ends.
  const balanceAt = (iso) => visible.reduce((bal, t) => (t.date > iso ? bal - effect(t) : bal), balance)
  const points = months.map((m) => ({ label: m.label, actual: balanceAt(m.end), projected: null }))
  points.push({ label: 'Now', actual: balance, projected: balance })
  points.push({ label: format(endOfMonth(today), 'MMM d'), actual: null, projected: monthEnd })
  for (let i = 1; i <= AHEAD_MONTHS; i++) {
    points.push({ label: format(addMonths(today, i), 'MMM'), actual: null, projected: monthEnd + monthlyNet * i })
  }

  // Categories: this month so far vs a typical month, biggest first.
  const byGroup = new Map()
  const add = (t, key) => {
    const g = groupOf(categoryById, t.categoryId)
    const id = g?.id ?? 'unknown'
    const row = byGroup.get(id) ?? { id, name: g?.name ?? 'Unknown', color: categoryColor(g?.name ?? 'Unknown', Math.floor((g?.order ?? 0) / 100)), typical: 0, soFar: 0 }
    row[key] += t.amount
    byGroup.set(id, row)
  }
  histFlows.filter((t) => t.type === 'expense').forEach((t) => add(t, 'typical'))
  now.filter((t) => t.type === 'expense').forEach((t) => add(t, 'soFar'))
  const categories = [...byGroup.values()]
    .map((r) => ({ ...r, typical: Math.round(r.typical / n) }))
    .sort((a, b) => Math.max(b.typical, b.soFar) - Math.max(a.typical, a.soFar))

  return {
    basis: { months: n, from: months[0].start, to: months[n - 1].end },
    avgIncome,
    avgExpense,
    avgTransfers,
    monthlyNet,
    month: { label: format(today, 'MMMM'), incomeSoFar, spentSoFar, expectedSpend, expectedIncome, monthEnd, daysLeft, dim },
    points,
    final: points[points.length - 1],
    categories,
  }
}
