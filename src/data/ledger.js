// Pure money rules shared by the Firestore layer, the importer and the preview harness.

/** How a transaction moves account balances: { accountId: signedCentavos }. */
export function balanceEffects(tx) {
  if (!tx) return {}
  const a = Number(tx.amount)
  if (tx.type === 'income') return { [tx.accountId]: a }
  if (tx.type === 'expense') return { [tx.accountId]: -a }
  if (tx.type === 'transfer') return { [tx.accountId]: -a, [tx.toAccountId]: a }
  return {}
}

/** Net change from replacing `before` with `after` (either may be null for add/delete). Zero entries dropped. */
export function balanceDelta(before, after) {
  const out = {}
  for (const [id, v] of Object.entries(balanceEffects(before))) out[id] = (out[id] ?? 0) - v
  for (const [id, v] of Object.entries(balanceEffects(after))) out[id] = (out[id] ?? 0) + v
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== 0))
}

/** Effect on the user's TOTAL money: transfers move money between own accounts, so they are 0. */
export const netWorthEffect = (tx) => (tx.type === 'income' ? tx.amount : tx.type === 'expense' ? -tx.amount : 0)

/** Recompute every account balance from scratch (repair tool / after import). */
export function computeBalances(accounts, transactions) {
  const out = Object.fromEntries(accounts.map((a) => [a.id, Number(a.openingBalance) || 0]))
  for (const tx of transactions) {
    for (const [id, v] of Object.entries(balanceEffects(tx))) if (id in out) out[id] += v
  }
  return out
}

/** Newest first: by date, then time (records without a time sort last within their day). */
export const byNewest = (a, b) =>
  a.date !== b.date ? (a.date < b.date ? 1 : -1) : (b.time ?? '') > (a.time ?? '') ? 1 : (b.time ?? '') < (a.time ?? '') ? -1 : 0

/** Validates a transaction draft before writing; returns an error message or null. Mirrors firestore.rules. */
export function validateTransaction(tx) {
  if (!['income', 'expense', 'transfer'].includes(tx.type)) return 'Choose expense, income or transfer.'
  if (!Number.isInteger(tx.amount) || tx.amount <= 0) return 'Enter an amount above zero.'
  if (tx.amount > 100_000_000_000) return 'That amount is too large.'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tx.date ?? '')) return 'Choose a date.'
  if (tx.time && !/^\d{2}:\d{2}$/.test(tx.time)) return 'Time must be HH:MM.'
  if (!tx.accountId) return 'Choose an account.'
  if (tx.type === 'transfer') {
    if (!tx.toAccountId) return 'Choose the account the money goes to.'
    if (tx.toAccountId === tx.accountId) return 'Pick two different accounts.'
  } else if (!tx.categoryId) return 'Choose a category.'
  if ((tx.note ?? '').length > 500) return 'Note is too long (500 characters max).'
  return null
}
