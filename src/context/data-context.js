import { createContext } from 'react'

/**
 * Shape (real: DataProvider.jsx, mock: dev/Preview.jsx):
 * { status: 'loading'|'ready'|'error', error, profile, accounts, categories, accountById, categoryById, balance,
 *   subscribeTransactions(startISO, onData, onError) → unsubscribe,
 *   addTransaction(draft), updateTransaction(before, draft), deleteTransaction(before),
 *   createAccount(fields), updateAccount(account, patch), planImport(csvText), applyImport(plan), recalculate(),
 *   budgets, saveBudget({ categoryId, limit }), deleteBudget(categoryId),
 *   goals, saveGoal(goal|null, fields), moveGoalMoney(goal, { amount, date, note }), setGoalStatus(goal, status), deleteGoal(goal),
 *   recurring, saveRule(rule|null, fields), deleteRule(rule), postRule(rule, dates, knownIds?), skipRule(rule, date) }
 * Field shapes: src/lib/budgets.js, src/lib/goals.js, src/lib/recurring.js; validation: src/data/plans.js.
 * All money is integer centavos.
 */
export const DataContext = createContext(null)
