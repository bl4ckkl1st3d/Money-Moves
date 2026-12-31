// Budgets, goals and recurring rules: validation + clean field sets, shared by the local store and
// Firestore. Mirrors firestore.rules (validBudget / validGoal / validRecurring).
import { validateTransaction } from './ledger.js'
import { firstOnOrAfter } from '../lib/recurring.js'

const MAX_AMOUNT = 100_000_000_000
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '')

/* ------------------------------------------------------------------ budgets */

export function budgetFields({ categoryId, limit }, todayISO) {
  if (!categoryId) throw new Error('Choose a category.')
  if (!Number.isInteger(limit) || limit <= 0) throw new Error('Enter a monthly limit above zero.')
  if (limit > MAX_AMOUNT) throw new Error('That limit is too large.')
  return { categoryId, limit, startMonth: todayISO.slice(0, 7) }
}

/* ------------------------------------------------------------------ goals */

export function goalFields({ name, target, targetDate, accountId }) {
  const clean = (name ?? '').trim()
  if (!clean) throw new Error('Give the goal a name.')
  if (clean.length > 60) throw new Error('Name is too long (60 characters max).')
  if (!Number.isInteger(target) || target <= 0) throw new Error('Enter a target above zero.')
  if (target > MAX_AMOUNT) throw new Error('That target is too large.')
  if (targetDate && !isDate(targetDate)) throw new Error('Choose a valid target date.')
  return { name: clean, target, targetDate: targetDate || null, accountId: accountId || null }
}

export function goalEntry({ amount, date, note }, newId) {
  if (!Number.isInteger(amount) || amount === 0) throw new Error('Enter an amount.')
  if (Math.abs(amount) > MAX_AMOUNT) throw new Error('That amount is too large.')
  if (!isDate(date)) throw new Error('Choose a date.')
  const text = (note ?? '').trim()
  if (text.length > 120) throw new Error('Note is too long (120 characters max).')
  return { id: newId, date, amount, note: text }
}

/** Status after `saved` changes: reaching the target marks it achieved, dropping below reopens it. */
export const goalStatusFor = (goal, saved) =>
  goal.status === 'archived' ? 'archived' : saved >= goal.target ? 'achieved' : 'active'

/* ------------------------------------------------------------------ recurring */

/**
 * Clean rule fields. Records are only added from `todayISO` on: a start date in the past just anchors
 * the schedule, so creating "Salary since January" never duplicates imported history.
 */
export function ruleFields(f, todayISO) {
  const template = {
    type: f.template.type,
    amount: f.template.amount,
    accountId: f.template.accountId,
    toAccountId: f.template.type === 'transfer' ? f.template.toAccountId : null,
    categoryId: f.template.type === 'transfer' ? null : f.template.categoryId,
    note: (f.template.note ?? '').trim(),
  }
  const problem = validateTransaction({ ...template, date: todayISO })
  if (problem) throw new Error(problem)
  if (!template.note) throw new Error('Give it a name, e.g. Rent or Netflix.')
  if (!['weekly', 'monthly', 'yearly'].includes(f.freq)) throw new Error('Choose how often it repeats.')
  const interval = Number(f.interval) || 1
  if (!Number.isInteger(interval) || interval < 1 || interval > 52) throw new Error('Repeat every 1 to 52.')
  if (!isDate(f.startDate)) throw new Error('Choose the first date.')
  if (f.endDate && (!isDate(f.endDate) || f.endDate < f.startDate)) throw new Error('The end date must be after the first date.')

  const rule = { template, freq: f.freq, interval, startDate: f.startDate, endDate: f.endDate || null, autoPost: !!f.autoPost, active: f.active ?? true }
  const from = f.startDate > todayISO ? f.startDate : todayISO
  return { ...rule, nextDate: firstOnOrAfter(rule, from) }
}
