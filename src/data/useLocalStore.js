// In-browser data store with the same interface as DataProvider (see context/data-context.js).
// Used by LocalDataProvider (persisted to localStorage, testing mode) and the dev preview (memory only).
import { useCallback, useEffect, useMemo, useState } from 'react'
import { balanceDelta, byNewest, computeBalances, validateTransaction } from './ledger.js'
import { planWalletImport } from './importWallet.js'
import { defaultAccount, seedCategories } from './seed.js'
import { todayISO } from '../lib/format.js'

const newId = (prefix) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`

export const emptyDb = () => ({ version: 2, accounts: [defaultAccount(todayISO())], categories: seedCategories(), transactions: [] })

export function loadDb(key) {
  try {
    const raw = localStorage.getItem(key)
    const db = raw ? JSON.parse(raw) : null
    if (db?.version === 2 && Array.isArray(db.transactions)) return db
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
