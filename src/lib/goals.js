// Savings goals: progress math, no data access.
// A goal: { id, name, target, targetDate|null, accountId|null, saved, status: 'active'|'achieved'|'archived',
//           log: [{ id, date, amount (signed centavos), note }] }
// Goals are earmarks: adding money to one doesn't move money between accounts. `accountId` says
// where the money is kept, so the app can warn when that account holds less than its goals.
import { differenceInCalendarMonths } from 'date-fns'
import { parseISODate } from './format.js'

export const MAX_LOG = 300

export function goalProgress(goal, todayISO) {
  const saved = Math.max(0, goal.saved ?? 0)
  const left = Math.max(0, goal.target - saved)
  const ratio = goal.target ? Math.min(1, saved / goal.target) : 0
  let monthsLeft = null
  let perMonth = null
  let late = false
  if (goal.targetDate && left > 0) {
    // Count the current month as one to save in, so "due this month" asks for the whole remainder.
    monthsLeft = differenceInCalendarMonths(parseISODate(goal.targetDate), parseISODate(todayISO)) + 1
    late = goal.targetDate < todayISO
    perMonth = monthsLeft > 0 ? Math.ceil(left / monthsLeft) : left
  }
  return { saved, left, ratio, done: left === 0, monthsLeft, perMonth, late }
}

/** Accounts whose balance is below what their active goals say is kept there: [{ account, earmarked }]. */
export function shortAccounts(goals, accountById) {
  const sums = new Map()
  for (const g of goals) {
    if (g.status === 'archived' || !g.accountId) continue
    sums.set(g.accountId, (sums.get(g.accountId) ?? 0) + Math.max(0, g.saved ?? 0))
  }
  return [...sums]
    .map(([id, earmarked]) => ({ account: accountById.get(id), earmarked }))
    .filter((x) => x.account && x.account.balance < x.earmarked)
}
