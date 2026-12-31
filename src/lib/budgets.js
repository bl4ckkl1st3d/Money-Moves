// Monthly budgets (DATABASE.md §2 budgets): pure math over the month's transactions, all accounts.
// A budget: { id (= categoryId), categoryId, limit (centavos/month), startMonth 'YYYY-MM' }.
// A budget on a group (Food & Drinks) covers its subcategories too. Refunds (income filed under
// the category) count back against the spending.
import { endOfMonth, format, getDaysInMonth, startOfMonth, subMonths } from 'date-fns'
import { parseISODate } from './format.js'
import { toISO } from './period.js'

/** The category plus, for a group, all its subcategories. */
export function familyOf(categoryId, categories) {
  return new Set([categoryId, ...categories.filter((c) => c.parentId === categoryId).map((c) => c.id)])
}

/** Net spent in `family` between two ISO dates (inclusive). */
function spentIn(transactions, family, from, to) {
  let spent = 0
  for (const t of transactions) {
    if (t.date < from || t.date > to || !family.has(t.categoryId)) continue
    if (t.type === 'expense') spent += t.amount
    else if (t.type === 'income') spent -= t.amount
  }
  return Math.max(0, spent)
}

export function monthBounds(todayISO) {
  const today = parseISODate(todayISO)
  return {
    start: toISO(startOfMonth(today)),
    end: toISO(endOfMonth(today)),
    label: format(today, 'MMMM'),
    day: today.getDate(),
    days: getDaysInMonth(today),
  }
}

/**
 * Status of every budget for the month containing `todayISO`.
 * Returns { month, rows: [{ budget, category, spent, left, ratio, pace, projected, state }], total }
 * state: 'over' (past the limit) | 'warn' (ahead of pace, will likely go over) | 'ok'.
 */
export function budgetStatus(budgets, transactions, categories, todayISO) {
  const month = monthBounds(todayISO)
  const byId = new Map(categories.map((c) => [c.id, c]))
  const budgeted = new Set(budgets.map((b) => b.categoryId))
  const pace = month.day / month.days

  const rows = budgets
    .filter((b) => byId.has(b.categoryId))
    .map((b) => {
      const category = byId.get(b.categoryId)
      const spent = spentIn(transactions, familyOf(b.categoryId, categories), month.start, month.end)
      const projected = Math.round(spent / pace)
      const ratio = b.limit ? spent / b.limit : 0
      const state = spent > b.limit ? 'over' : projected > b.limit && ratio > pace ? 'warn' : 'ok'
      return { budget: b, category, spent, left: b.limit - spent, ratio, projected, state }
    })
    .sort((a, b) => (a.category.order ?? 0) - (b.category.order ?? 0))

  // Totals skip a subcategory budget when its group has one too, so nothing is counted twice.
  const top = rows.filter((r) => !(r.category.parentId && budgeted.has(r.category.parentId)))
  const limit = top.reduce((s, r) => s + r.budget.limit, 0)
  const spent = top.reduce((s, r) => s + r.spent, 0)
  return { month, pace, rows, total: { limit, spent, left: limit - spent, ratio: limit ? spent / limit : 0 } }
}

/**
 * Suggested limit: the average of the last `months` complete months, rounded up to ₱100.
 * `transactions` must reach back that far. Returns 0 when there's no history.
 */
export function suggestLimit(categoryId, categories, transactions, todayISO, months = 3) {
  const family = familyOf(categoryId, categories)
  const thisMonth = startOfMonth(parseISODate(todayISO))
  let total = 0
  for (let i = 1; i <= months; i++) {
    const m = subMonths(thisMonth, i)
    total += spentIn(transactions, family, toISO(m), toISO(endOfMonth(m)))
  }
  const avg = total / months
  return avg > 0 ? Math.ceil(avg / 10000) * 10000 : 0
}

/** ISO start of the window suggestLimit() needs. */
export const suggestionStart = (todayISO, months = 3) => toISO(subMonths(startOfMonth(parseISODate(todayISO)), months))
