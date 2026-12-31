// Recurring rules (DATABASE.md §2 recurring, §5): pure date math, no data access.
// A rule: { id, template: { type, amount, accountId, toAccountId, categoryId, note },
//           freq: 'weekly'|'monthly'|'yearly', interval, startDate, endDate|null, nextDate, autoPost, active }
// Monthly rules repeat on startDate's day; a 31st falls on the last day of shorter months.
import { addDays, addMonths, addYears, getDaysInMonth } from 'date-fns'
import { parseISODate } from './format.js'
import { toISO } from './period.js'

export const FREQS = [
  { id: 'weekly', label: 'Weekly', unit: 'week' },
  { id: 'monthly', label: 'Monthly', unit: 'month' },
  { id: 'yearly', label: 'Yearly', unit: 'year' },
]

const MAX_STEPS = 2000

/** The k-th occurrence (k = 0 is startDate itself). */
export function occurrenceAt(rule, k) {
  const start = parseISODate(rule.startDate)
  const n = k * (rule.interval || 1)
  if (rule.freq === 'weekly') return toISO(addDays(start, 7 * n))
  if (rule.freq === 'yearly') return toISO(addYears(start, n)) // date-fns clamps Feb 29 → Feb 28
  // monthly: keep the start's day, clamped to the month's length
  const month = addMonths(new Date(start.getFullYear(), start.getMonth(), 1), n)
  const day = Math.min(start.getDate(), getDaysInMonth(month))
  return toISO(new Date(month.getFullYear(), month.getMonth(), day))
}

/** Every occurrence date in [fromISO, toISO], ascending, respecting endDate. */
export function occurrencesBetween(rule, fromISO, toISOdate) {
  const out = []
  for (let k = 0; k < MAX_STEPS; k++) {
    const d = occurrenceAt(rule, k)
    if (d > toISOdate || (rule.endDate && d > rule.endDate)) break
    if (d >= fromISO) out.push(d)
  }
  return out
}

/** First occurrence strictly after `iso`, or null when the rule has ended. */
export function nextAfter(rule, iso) {
  for (let k = 0; k < MAX_STEPS; k++) {
    const d = occurrenceAt(rule, k)
    if (rule.endDate && d > rule.endDate) return null
    if (d > iso) return d
  }
  return null
}

/** First occurrence on or after `iso` (used for a new rule's nextDate). */
export const firstOnOrAfter = (rule, iso) => nextAfter(rule, toISO(addDays(parseISODate(iso), -1)))

/** Occurrences not yet posted, up to and including today. */
export const dueDates = (rule, today) =>
  rule.active && rule.nextDate && rule.nextDate <= today ? occurrencesBetween(rule, rule.nextDate, today) : []

/** "Every month on the 15th" / "Every 2 weeks on Friday" / "Every year on Mar 3". */
export function describeRule(rule) {
  const start = parseISODate(rule.startDate)
  const n = rule.interval || 1
  const every = (unit) => (n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`)
  if (rule.freq === 'weekly') return `${every('week')} on ${start.toLocaleDateString('en-PH', { weekday: 'long' })}`
  if (rule.freq === 'yearly') return `${every('year')} on ${start.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`
  const day = start.getDate()
  const nth = day === 31 ? 'last day' : `${day}${ordinal(day)}`
  return `${every('month')} on the ${nth}`
}

function ordinal(n) {
  if (n % 100 >= 11 && n % 100 <= 13) return 'th'
  return { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th'
}

/** Signed monthly effect on total money (transfers are 0), for summaries. */
export function monthlyAmount(rule) {
  const { type, amount } = rule.template
  if (type === 'transfer') return 0
  const per = rule.freq === 'weekly' ? 52 / 12 / (rule.interval || 1) : rule.freq === 'yearly' ? 1 / 12 / (rule.interval || 1) : 1 / (rule.interval || 1)
  return Math.round((type === 'income' ? amount : -amount) * per)
}

/** Fixed record ID for one occurrence, so it can never be posted twice (DATABASE.md §2). */
export const occurrenceId = (ruleId, date) => `${ruleId}_${date}`

/** The transaction a rule posts for `date`. */
export const recordFor = (rule, date) => ({
  ...rule.template,
  id: occurrenceId(rule.id, date),
  date,
  time: null,
  recurringId: rule.id,
})

/**
 * Upcoming occurrences of all active rules in [today, today + days], plus overdue ones that wait for
 * confirmation. Sorted by date: [{ rule, date, overdue }].
 */
export function upcoming(rules, today, days = 30) {
  const until = toISO(addDays(parseISODate(today), days))
  const out = []
  for (const rule of rules) {
    if (!rule.active || !rule.nextDate) continue
    for (const date of occurrencesBetween(rule, rule.nextDate, until)) out.push({ rule, date, overdue: date < today })
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}
