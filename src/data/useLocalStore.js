// In-browser data store with the same interface as DataProvider (see context/data-context.js).
// Used by LocalDataProvider (persisted to localStorage, testing mode) and the dev preview (memory only).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { balanceDelta, byNewest, computeBalances, validateTransaction } from './ledger.js'
import { planWalletImport } from './importWallet.js'
import { defaultAccount, seedCategories } from './seed.js'
import { budgetFields, goalEntry, goalFields, goalStatusFor, ruleFields } from './plans.js'
import { todayISO } from '../lib/format.js'
import { MAX_LOG } from '../lib/goals.js'
import { nextAfter, recordFor } from '../lib/recurring.js'

const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

const PLAN_DEFAULTS = { budgets: [], goals: [], recurring: [] }

export const emptyDb = () => ({ version: 2, accounts: [defaultAccount(todayISO())], categories: seedCategories(), transactions: [], ...PLAN_DEFAULTS })

export function loadDb(key) {
  try {
    const raw = localStorage.getItem(key)
    const db = raw ? JSON.parse(raw) : null
    if (db?.version === 2 && Array.isArray(db.transactions)) return { ...PLAN_DEFAULTS, ...db } // saves from before plans existed
  } catch (err) {
    console.error('Could not read saved data', err)
  }
  return emptyDb()
}

/**
 * @param initial    () => db   ({ accounts, categories, transactions })
 * @param storageKey localStorage key to persist under, or null for memory only
 * @param status     'ready' | 'loading' | 'error' (preview can force states)
 */
export default function useLocalStore({ initial, storageKey = null, status = 'ready', error = null }) {
  const [db, setDb] = useState(initial)
  const [saveError, setSaveError] = useState(null)

  useEffect(() => {
    if (!storageKey) return
    try {
      localStorage.setItem(storageKey, JSON.stringify({ version: 2, ...db }))
    } catch (err) {
      // Quota exceeded or storage disabled: keep working in memory, surface it once.
      console.error('Could not save data to this browser', err)
      Promise.resolve().then(() => setSaveError(err))
    }
  }, [db, storageKey])

  // Re-created when transactions change, so usePeriodTransactions re-subscribes and sees the update.
  const subscribeTransactions = useCallback(
    (startISO, onData) => {
      const list = db.transactions.filter((t) => t.date >= startISO).sort(byNewest)
      queueMicrotask(() => onData(list))
      return () => {}
    },
    [db.transactions],
  )

  return useMemo(() => {
    const write = (fn) => {
      setDb(fn)
      return Promise.resolve()
    }
    const moveBalances = (accounts, delta) => accounts.map((a) => (delta[a.id] ? { ...a, balance: a.balance + delta[a.id] } : a))
    const checked = (draft) => {
      const err = validateTransaction(draft)
      if (err) throw new Error(err)
      return {
        type: draft.type,
        amount: draft.amount,
        date: draft.date,
        time: draft.time || null,
        accountId: draft.accountId,
        toAccountId: draft.type === 'transfer' ? draft.toAccountId : null,
        categoryId: draft.type === 'transfer' ? null : draft.categoryId,
        note: (draft.note ?? '').trim(),
        ...(draft.recurringId ? { recurringId: draft.recurringId } : {}),
      }
    }
    const recalc = (s) => {
      const balances = computeBalances(s.accounts, s.transactions)
      return { ...s, accounts: s.accounts.map((a) => ({ ...a, balance: balances[a.id] })) }
    }

    return {
      backend: storageKey ? 'local' : 'memory',
      status: saveError ? 'ready' : status,
      error,
      saveError,
      profile: { currency: 'PHP' },
      accounts: db.accounts,
      categories: db.categories,
      accountById: new Map(db.accounts.map((a) => [a.id, a])),
      categoryById: new Map(db.categories.map((c) => [c.id, c])),
      balance: db.accounts.reduce((s, a) => s + (a.balance ?? 0), 0),
      subscribeTransactions,

      addTransaction: async (draft) => {
        const tx = checked(draft)
        return write((s) => ({
          ...s,
          transactions: [...s.transactions, { ...tx, id: newId('tx') }],
          accounts: moveBalances(s.accounts, balanceDelta(null, tx)),
        }))
      },
      updateTransaction: async (before, draft) => {
        const tx = checked(draft)
        return write((s) => ({
          ...s,
          transactions: s.transactions.map((t) => (t.id === before.id ? { ...tx, id: before.id } : t)),
          accounts: moveBalances(s.accounts, balanceDelta(before, tx)),
        }))
      },
      deleteTransaction: async (before) =>
        write((s) => ({
          ...s,
          transactions: s.transactions.filter((t) => t.id !== before.id),
          accounts: moveBalances(s.accounts, balanceDelta(before, null)),
        })),

      createAccount: async ({ name, type, openingBalance = 0 }) =>
        write((s) => ({
          ...s,
          accounts: [
            ...s.accounts,
            { id: newId('acc'), name: name.trim(), type: (type || 'Cash').trim(), openingBalance, openingDate: todayISO(), balance: openingBalance, icon: 'wallet', order: s.accounts.length, archived: false },
          ],
        })),
      updateAccount: async (account, patch) =>
        write((s) => ({
          ...s,
          accounts: s.accounts.map((a) => {
            if (a.id !== account.id) return a
            const next = { ...a }
            if (patch.name !== undefined) next.name = patch.name.trim()
            if (patch.type !== undefined) next.type = patch.type.trim()
            if (patch.archived !== undefined) next.archived = patch.archived
            if (patch.openingBalance !== undefined) {
              next.balance = a.balance + (patch.openingBalance - (a.openingBalance ?? 0))
              next.openingBalance = patch.openingBalance
            }
            return next
          }),
        })),

      // ---- budgets (one per category, id = categoryId)
      budgets: db.budgets ?? [],
      saveBudget: async (fields) => {
        const b = budgetFields(fields, todayISO())
        return write((s) => ({ ...s, budgets: [...(s.budgets ?? []).filter((x) => x.id !== b.categoryId), { ...b, id: b.categoryId }] }))
      },
      deleteBudget: async (categoryId) => write((s) => ({ ...s, budgets: (s.budgets ?? []).filter((x) => x.id !== categoryId) })),

      // ---- goals
      goals: db.goals ?? [],
      saveGoal: async (goal, fields) => {
        const g = goalFields(fields)
        return write((s) => ({
          ...s,
          goals: goal
            ? s.goals.map((x) => (x.id === goal.id ? { ...x, ...g, status: goalStatusFor({ ...x, ...g }, x.saved) } : x))
            : [...(s.goals ?? []), { ...g, id: newId('goal'), saved: 0, status: 'active', log: [], createdAt: todayISO() }],
        }))
      },
      moveGoalMoney: async (goal, entry) => {
        const e = goalEntry(entry, newId('e'))
        return write((s) => ({
          ...s,
          goals: s.goals.map((x) => {
            if (x.id !== goal.id) return x
            const saved = (x.saved ?? 0) + e.amount
            return { ...x, saved, status: goalStatusFor(x, saved), log: [e, ...(x.log ?? [])].slice(0, MAX_LOG) }
          }),
        }))
      },
      setGoalStatus: async (goal, status) =>
        write((s) => ({ ...s, goals: s.goals.map((x) => (x.id === goal.id ? { ...x, status: status === 'active' ? goalStatusFor({ ...x, status }, x.saved) : status } : x)) })),
      deleteGoal: async (goal) => write((s) => ({ ...s, goals: s.goals.filter((x) => x.id !== goal.id) })),

      // ---- recurring rules
      recurring: db.recurring ?? [],
      saveRule: async (rule, fields) => {
        const r = ruleFields(fields, todayISO())
        return write((s) => ({
          ...s,
          recurring: rule ? s.recurring.map((x) => (x.id === rule.id ? { ...x, ...r } : x)) : [...(s.recurring ?? []), { ...r, id: newId('rule') }],
        }))
      },
      deleteRule: async (rule) => write((s) => ({ ...s, recurring: s.recurring.filter((x) => x.id !== rule.id) })),
      /** Post the given occurrence dates (ascending) as records, then move nextDate past the last one. */
      postRule: async (rule, dates) =>
        write((s) => {
          const current = s.recurring.find((x) => x.id === rule.id)
          if (!current || !dates.length) return s
          const have = new Set(s.transactions.map((t) => t.id))
          const fresh = dates.map((d) => recordFor(current, d)).filter((t) => !have.has(t.id)) // fixed IDs: never twice
          const accounts = fresh.reduce((acc, t) => moveBalances(acc, balanceDelta(null, t)), s.accounts)
          const nextDate = nextAfter(current, dates.at(-1))
          return {
            ...s,
            accounts,
            transactions: [...s.transactions, ...fresh],
            recurring: s.recurring.map((x) => (x.id === rule.id ? { ...x, nextDate, active: nextDate ? x.active : false } : x)),
          }
        }),
      skipRule: async (rule, date) =>
        write((s) => ({
          ...s,
          recurring: s.recurring.map((x) => {
            if (x.id !== rule.id) return x
            const nextDate = nextAfter(x, date)
            return { ...x, nextDate, active: nextDate ? x.active : false }
          }),
        })),

      planImport: (text) => planWalletImport(text, { accounts: db.accounts, categories: db.categories }, todayISO()),
      applyImport: async (plan) => {
        const ids = new Set(plan.transactions.map((t) => t.id))
        setDb((s) =>
          recalc({
            ...s,
            accounts: [...s.accounts, ...plan.newAccounts],
            categories: [...s.categories, ...plan.newCategories],
            // Same IDs replace earlier copies, so importing a file twice never duplicates.
            transactions: [...s.transactions.filter((t) => !ids.has(t.id)), ...plan.transactions],
          }),
        )
        return { accounts: db.accounts.length + plan.newAccounts.length, records: plan.transactions.length }
      },
      recalculate: async () => {
        setDb(recalc)
        return { accounts: db.accounts.length, records: db.transactions.length }
      },
      /** Testing only: wipe everything back to a fresh start (one Cash account, default categories). */
      resetAll: async () => write(() => emptyDb()),
    }
  }, [db, status, error, saveError, storageKey, subscribeTransactions])
}
