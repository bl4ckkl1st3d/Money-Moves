// Dev-only sample data for the ?preview= harness. Deterministic, relative to today. Money in centavos.
import { format, subDays } from 'date-fns'
import { seedCategories, subId } from '../data/seed.js'

const LONG_NOTE =
  'Annual renewal for the shared family streaming, cloud storage and password manager bundle, split four ways, remind everyone to reimburse before the end of January'

function rng(seed) {
  let s = seed
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296)
}

export const mockCategories = () => seedCategories()

export const mockAccounts = () => [
  { id: 'cash', name: 'Cash', type: 'Cash', openingBalance: 500000, openingDate: '2026-01-01', balance: 0, icon: 'wallet', order: 0, archived: false },
  { id: 'acc_bpi', name: 'BPI Savings', type: 'Bank', openingBalance: 2500000, openingDate: '2026-01-01', balance: 0, icon: 'wallet', order: 1, archived: false },
  { id: 'acc_gcash', name: 'GCash', type: 'E-wallet', openingBalance: 0, openingDate: '2026-01-01', balance: 0, icon: 'wallet', order: 2, archived: false },
]

export function makeTransactions(today = new Date(), days = 120) {
  const rand = rng(42)
  const out = []
  let id = 0
  const peso = (n) => Math.round(n * 100)
  const time = () => `${String(7 + Math.floor(rand() * 15)).padStart(2, '0')}:${String(Math.floor(rand() * 60)).padStart(2, '0')}`
  const add = (date, type, amount, [group, name] = [], note = '', accountId = 'cash', toAccountId = null) =>
    out.push({
      id: `mock-${id++}`,
      type,
      amount: peso(amount),
      date: format(date, 'yyyy-MM-dd'),
      time: time(),
      accountId,
      toAccountId,
      categoryId: type === 'transfer' ? null : subId(group, name),
      note,
    })

  for (let i = days; i >= 0; i--) {
    const d = subDays(today, i)
    const dom = d.getDate()
    if (dom === 15 || dom === 30) add(d, 'income', 24000, ['Income', 'Wage, invoices'], 'Payroll', 'acc_bpi')
    if (dom === 16) add(d, 'transfer', 8000, [], 'Spending money', 'acc_bpi', 'cash')
    if (dom === 3) add(d, 'expense', 12000, ['Housing', 'Housing'], 'Rent', 'acc_bpi')
    if (dom === 5) add(d, 'expense', 1400 + rand() * 600, ['Housing', 'Energy, utilities'], 'Meralco')
    if (dom === 20) add(d, 'transfer', 1000, [], 'Top-up', 'cash', 'acc_gcash')
    if (rand() > 0.3) add(d, 'expense', 80 + rand() * 300, ['Food & Drinks', rand() > 0.4 ? 'Restaurant, fast-food' : 'Groceries'], rand() > 0.5 ? 'Jabee' : '')
    if (rand() > 0.75) add(d, 'expense', 300 + rand() * 500, ['Vehicle', 'Fuel'])
    if (rand() > 0.88) add(d, 'expense', 200 + rand() * 1800, ['Shopping', 'Clothes & Footwear'], 'Shopee', 'acc_gcash')
    if (rand() > 0.92) add(d, 'expense', 150 + rand() * 600, ['Life & Entertainment', 'Hobbies'])
  }
  add(subDays(today, 1), 'expense', 964, ['Communication, PC', 'Software, apps, games'], LONG_NOTE, 'acc_gcash')
  return out
}
