// Forecast from history (no recurring rules yet): averages of the last few complete months,
// applied to the accounts in view. All money in centavos. Pure: give it transactions + today.
import { addMonths, differenceInCalendarDays, endOfMonth, format, getDaysInMonth, startOfMonth, subMonths } from 'date-fns'
import { balanceEffects, netWorthEffect } from '../data/ledger.js'
import { categoryColor } from '../data/seed.js'
import { groupOf } from './transactions.js'
import { toISO } from './period.js'

// User-selectable: how many complete months the averages use, and how far ahead to project.
export const LOOKBACK_OPTIONS = [3, 6, 12]
export const AHEAD_OPTIONS = [3, 6, 12]
export const LOOKBACK_MONTHS = 6
export const AHEAD_MONTHS = 3

/** First day of the month `lookback` months before `today`'s month: the read window the page needs. */
export const forecastStart = (today = new Date(), lookback = LOOKBACK_MONTHS) => toISO(startOfMonth(subMonths(today, lookback)))

/**
 * Transfers in/out of the accounts in view, per other account and direction. One counts as
 * REGULAR (and is projected) only if it happened in at least half of the basis months and at
 * least once in the last 2 of them, i.e. it's a habit that's still going. Anything else (a
 * one-time ₱50K move to savings, or a monthly top-up that stopped) is one-off: it's in the
 * actual balance line but isn't repeated into the future.
 */
function classifyTransfers(transfers, months, only) {
  const recentFrom = months[Math.max(0, months.length - 2)].start
  const streams = new Map()
  for (const t of transfers) {
    const out = only.has(t.accountId) && !only.has(t.toAccountId)
    const inn = only.has(t.toAccountId) && !only.has(t.accountId)
    if (!out && !inn) continue // between two accounts in view: nets to 0
    const other = out ? t.toAccountId : t.accountId
    const key = `${out ? 'out' : 'in'}:${other}`
    const s = streams.get(key) ?? { key, other, direction: out ? 'out' : 'in', total: 0, count: 0, months: new Set(), last: '' }
    s.total += out ? -t.amount : t.amount
    s.count += 1
    s.months.add(t.date.slice(0, 7))
    if (t.date > s.last) s.last = t.date
    streams.set(key, s)
  }
  const regular = []
  const oneOff = []
  for (const s of streams.values()) {
    const isRegular = s.months.size >= Math.max(2, Math.ceil(months.length / 2)) && s.last >= recentFrom
    ;(isRegular ? regular : oneOff).push({ ...s, months: s.months.size })
  }
  return { regular, oneOff }
}

/**
 * @param txs          transactions dated >= forecastStart(today), any order
 * @param balance      today's stored balance of the accounts in view
 * @param accountIds   accounts in view (Set/array), or null for all
 * @returns null when there isn't a single complete month of history yet
 */
export function buildForecast(txs, { balance, accountIds = null, categoryById, today = new Date(), lookback = LOOKBACK_MONTHS, ahead = AHEAD_MONTHS }) {
  const only = accountIds ? new Set(accountIds) : null
  const effect = only
    ? (t) => Object.entries(balanceEffects(t)).reduce((acc, [id, v]) => (only.has(id) ? acc + v : acc), 0)
    : netWorthEffect
  const visible = only ? txs.filter((t) => only.has(t.accountId) || (t.type === 'transfer' && only.has(t.toAccountId))) : txs
  const flows = visible.filter((t) => t.type !== 'transfer' && (!only || only.has(t.accountId)))

  const todayISO = toISO(today)
  const monthStart = startOfMonth(today)
  const monthStartISO = toISO(monthStart)
  // History starts at the first record of ANY account: a quiet account still has (empty) months to average.
  const firstISO = txs.reduce((min, t) => (t.date < min ? t.date : min), todayISO)

  // Complete months in the window that are on/after the first record (empty months before history began don't count).
  const months = []
  for (let i = lookback; i >= 1; i--) {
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
  // Only regular transfers are projected (see classifyTransfers). With all accounts in view there are none.
  const histTransfers = histAll.filter((t) => t.type === 'transfer')
  const transfers = only ? classifyTransfers(histTransfers, months, only) : { regular: [], oneOff: [] }
  const avgTransfers = Math.round(transfers.regular.reduce((sum, r) => sum + r.total, 0) / n)
  const oneOffTotal = transfers.oneOff.reduce((sum, r) => sum + r.total, 0)
  const oneOffCount = transfers.oneOff.reduce((sum, r) => sum + r.count, 0)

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
  for (let i = 1; i <= ahead; i++) {
    points.push({ label: format(addMonths(today, i), 'MMM'), full: format(addMonths(today, i), 'MMMM yyyy'), actual: null, projected: monthEnd + monthlyNet * i })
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

  // Next month: a typical month, starting from where this month is expected to end.
  const nextMonth = addMonths(startOfMonth(today), 1)
  const next = {
    label: format(nextMonth, 'MMMM yyyy'),
    short: format(nextMonth, 'MMMM'),
    days: getDaysInMonth(nextMonth),
    start: monthEnd,
    income: avgIncome,
    spending: avgExpense,
    transfers: avgTransfers,
    end: monthEnd + monthlyNet,
    perDay: Math.round(avgExpense / getDaysInMonth(nextMonth)),
    categories: categories.filter((c) => c.typical > 0).sort((a, b) => b.typical - a.typical),
  }

  return {
    next,
    basis: { months: n, from: months[0].start, to: months[n - 1].end },
    avgIncome,
    avgExpense,
    avgTransfers,
    transfers: { regular: transfers.regular, oneOffTotal, oneOffCount },
    monthlyNet,
    month: { label: format(today, 'MMMM'), incomeSoFar, spentSoFar, expectedSpend, expectedIncome, monthEnd, daysLeft, dim },
    points,
    final: points[points.length - 1],
    categories,
  }
}
