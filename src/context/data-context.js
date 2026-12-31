import { createContext } from 'react'

/**
 * Shape (real: DataProvider.jsx, mock: dev/Preview.jsx):
 * { status: 'loading'|'ready'|'error', error, profile, accounts, categories, accountById, categoryById, balance,
 *   subscribeTransactions(startISO, onData, onError) → unsubscribe,
 *   addTransaction(draft), updateTransaction(before, draft), deleteTransaction(before),
 *   createAccount(fields), updateAccount(account, patch), planImport(csvText), applyImport(plan), recalculate() }
 * All money is integer centavos.
 */
export const DataContext = createContext(null)
