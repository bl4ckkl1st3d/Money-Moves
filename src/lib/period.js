import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  eachDayOfInterval,
  eachMonthOfInterval,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isSameMonth,
  isSameYear,
  startOfMonth,
  startOfWeek,
  startOfYear,
} from 'date-fns'
import { parseISODate } from './format.js'

export const toISO = (d) => format(d, 'yyyy-MM-dd')
const WEEK = { weekStartsOn: 0 } // Sunday, like the calendar widget

/** Bounds of the week / month / year containing `date`. */
export function boundsFor(unit, date) {
  if (unit === 'week') return [startOfWeek(date, WEEK), endOfWeek(date, WEEK)]
  if (unit === 'year') return [startOfYear(date), endOfYear(date)]
  return [startOfMonth(date), endOfMonth(date)]
}

function rangeLabel(start, end) {
  if (isSameMonth(start, end)) return `${format(start, 'MMM d')} – ${format(end, 'd, yyyy')}`
  if (isSameYear(start, end)) return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`
  return `${format(start, 'MMM d, yyyy')} – ${format(end, 'MMM d, yyyy')}`
}

function labelFor(unit, start, end, today) {
  if (unit === 'custom') return rangeLabel(start, end)
  const [thisStart] = boundsFor(unit, today)
  const step = unit === 'week' ? addWeeks : unit === 'year' ? addYears : addMonths
  const word = unit === 'week' ? 'week' : unit === 'year' ? 'year' : 'month'
  if (toISO(start) === toISO(thisStart)) return `This ${word}`
  if (toISO(start) === toISO(step(thisStart, -1))) return `Last ${word}`
  if (unit === 'year') return format(start, 'yyyy')
  if (unit === 'month') return format(start, 'MMMM yyyy')
  return rangeLabel(start, end)
}

/**
 * A reporting period. `unit` is 'week' | 'month' | 'year' | 'custom'; start/end are ISO dates (inclusive).
 * Returns bounds, a label, chart buckets (days for ≤ 92 days, else month-ends) and helpers.
 */
export function makePeriod(unit, startISO, endISO, today = new Date()) {
  const start = parseISODate(startISO)
  const end = parseISODate(endISO)
  const long = differenceInCalendarDays(end, start) > 92
  const buckets = long
    ? eachMonthOfInterval({ start, end }).map((m) => {
        const last = endOfMonth(m) > end ? end : endOfMonth(m)
        return { iso: toISO(last), tick: format(m, 'MMM') }
      })
    : eachDayOfInterval({ start, end }).map((d) => ({ iso: toISO(d), tick: format(d, 'd MMM') }))
  const todayISO = toISO(today)

  return {
    unit,
    start: startISO,
    end: endISO,
    label: labelFor(unit, start, end, today),
    buckets,
    todayISO,
    isFuture: (iso) => iso > todayISO,
  }
}

/** The week / month / year containing `date` (default: today). */
export function periodFor(unit, date = new Date(), today = new Date()) {
  const [s, e] = boundsFor(unit, date)
  return makePeriod(unit, toISO(s), toISO(e), today)
}

/** Same-sized period before (dir = -1) or after (dir = 1). */
export function shiftPeriod(period, dir, today = new Date()) {
  const start = parseISODate(period.start)
  if (period.unit === 'custom') {
    const days = differenceInCalendarDays(parseISODate(period.end), start) + 1
    return makePeriod('custom', toISO(addDays(start, dir * days)), toISO(addDays(parseISODate(period.end), dir * days)), today)
  }
  const step = period.unit === 'week' ? addWeeks : period.unit === 'year' ? addYears : addMonths
  return periodFor(period.unit, step(start, dir), today)
}

