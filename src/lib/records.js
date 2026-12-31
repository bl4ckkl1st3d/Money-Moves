// Display helpers for a single record.

/** "Food · Jabee" / "Transfer · Cash → Bybit" */
export function describeRecord(t, categoryById, accountById) {
  if (t.type === 'transfer') {
    const from = accountById.get(t.accountId)?.name ?? 'Unknown'
    const to = accountById.get(t.toAccountId)?.name ?? 'Unknown'
    return { title: 'Transfer', detail: [`${from} \u2192 ${to}`, t.note].filter(Boolean).join(' · ') }
  }
  return { title: categoryById.get(t.categoryId)?.name ?? 'Uncategorized', detail: t.note }
}
