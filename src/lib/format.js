import { CURRENCY, LOCALE } from '../config.js'

// ALL money in this app is an integer number of centavos (DATABASE.md §1). These helpers take centavos.

const currencyFmt = new Intl.NumberFormat(LOCALE, { style: 'currency', currency: CURRENCY })
const compactMoneyFmt = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  notation: 'compact',
  maximumFractionDigits: 1,
})
const compactFmt = new Intl.NumberFormat(LOCALE, { notation: 'compact', maximumFractionDigits: 1 })
const MINUS = '\u2212' // true minus sign, per DESIGN.md

const pesos = (centavos) => (centavos || 0) / 100

/** ₱1,234.50 (negatives with a true minus). */
export const formatMoney = (centavos) =>
  centavos < 0 ? `${MINUS}${currencyFmt.format(pesos(-centavos))}` : currencyFmt.format(pesos(centavos))

/** Same as formatMoney; kept as the name used for balances. */
export const formatBalance = formatMoney

/**
 * Money with an explicit sign: +₱10.00 / −₱10.00.
 * Pass signed centavos, or an unsigned amount plus the transaction type ('transfer' gets no sign).
 */
export const formatSigned = (centavos, type) => {
  if (type === 'transfer') return currencyFmt.format(pesos(Math.abs(centavos)))
  const value = type ? (type === 'expense' ? -Math.abs(centavos) : Math.abs(centavos)) : centavos || 0
  if (value === 0) return currencyFmt.format(0)
  return `${value < 0 ? MINUS : '+'}${currencyFmt.format(pesos(Math.abs(value)))}`
}

/** Short money for tight spots: ₱1.2K. */
export const formatCompactMoney = (centavos) => compactMoneyFmt.format(pesos(centavos))

/** Full amount under ₱10,000 (₱42.50), compact from there (₱13.7K): for tight rows. */
export const formatShortMoney = (centavos) => (Math.abs(centavos) >= 1_000_000 ? formatCompactMoney(centavos) : formatMoney(centavos))

/** Short axis label from centavos: 12.4K, 1.2M. */
export const formatCompact = (centavos) => compactFmt.format(pesos(centavos))

/** '1,234.5' / '₱1,234.50' / 1234.5 → 123450. Returns NaN for anything that isn't a plain amount. */
export function toCentavos(input) {
  const s = String(input ?? '').replace(/[₱,\s]/g, '').replace('\u2212', '-')
  if (!/^-?\d+(\.\d{0,2})?$/.test(s)) return NaN
  const negative = s.startsWith('-')
  const [whole, frac = ''] = s.replace('-', '').split('.')
  const value = Number(whole) * 100 + Number(frac.padEnd(2, '0'))
  return negative ? -value : value
}

/** 123450 → '1234.50' for form inputs. */
export const centavosToInput = (centavos) => (centavos / 100).toFixed(2)

// Parse 'YYYY-MM-DD' as a local date (new Date('YYYY-MM-DD') would be UTC and can shift a day)
export const parseISODate = (iso) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export const formatDate = (iso) =>
  parseISODate(iso).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' })

const pad = (n) => String(n).padStart(2, '0')

export const todayISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const nowHHMM = () => {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
