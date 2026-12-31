import { useCallback, useEffect, useMemo, useState } from 'react'
import { DataContext } from './data-context.js'
import useAuth from '../hooks/useAuth.js'
import * as store from '../data/firestore.js'
import { planWalletImport } from '../data/importWallet.js'
import { todayISO } from '../lib/format.js'

/**
 * Live user data (DATABASE.md §8): profile, accounts and categories stay subscribed; transactions are
 * subscribed per period by usePeriodTransactions(). Runs setup / v1 migration once per user.
 */
export default function DataProvider({ children }) {
  const { user } = useAuth()
  const uid = user?.uid
  const displayName = user?.displayName
  const [setup, setSetup] = useState({ uid: null, ok: false, error: null })
  const [live, setLive] = useState({ uid: null, profile: undefined, accounts: undefined, categories: undefined, error: null })

  // 1) Make sure the user's starting data exists (first sign-in / v1 → v2).
  useEffect(() => {
    if (!uid) return
    let active = true
    store
      .ensureSetup(uid, { displayName })
      .then(() => active && setSetup({ uid, ok: true, error: null }))
      .catch((error) => {
        console.error('Setup failed', error)
        if (active) setSetup({ uid, ok: false, error })
      })
    return () => {
      active = false
    }
  }, [uid, displayName])

  // 2) Then listen to the small collections.
  const ready = setup.uid === uid && setup.ok
  useEffect(() => {
    if (!uid || !ready) return
    const set = (key) => (value) => setLive((s) => ({ ...(s.uid === uid ? s : { uid }), [key]: value }))
    const fail = (error) => {
      console.error('Listener failed', error)
      setLive((s) => ({ ...s, uid, error }))
    }
    const subs = [
      store.listenUser(uid, set('profile'), fail),
      store.listenAccounts(uid, set('accounts'), fail),
      store.listenCategories(uid, set('categories'), fail),
      store.listenBudgets(uid, set('budgets'), fail),
      store.listenGoals(uid, set('goals'), fail),
      store.listenRecurring(uid, set('recurring'), fail),
    ]
    return () => subs.forEach((unsub) => unsub())
  }, [uid, ready])

  const subscribeTransactions = useCallback(
    (startISO, onData, onError) => store.listenTransactionsSince(uid, startISO, onData, onError),
    [uid],
  )

  const value = useMemo(() => {
    const mine = live.uid === uid
    const accounts = (mine && live.accounts) || []
    const categories = (mine && live.categories) || []
    const error = (setup.uid === uid && setup.error) || (mine && live.error) || null
    const loaded = ready && mine && live.accounts !== undefined && live.categories !== undefined
    const accountById = new Map(accounts.map((a) => [a.id, a]))
    const categoryById = new Map(categories.map((c) => [c.id, c]))

    return {
      backend: 'firestore',
      status: error ? 'error' : loaded ? 'ready' : 'loading',
      error,
      profile: mine ? live.profile : null,
      accounts,
      categories,
      accountById,
      categoryById,
      balance: accounts.reduce((sum, a) => sum + (a.balance ?? 0), 0),
      subscribeTransactions,
      addTransaction: (draft) => store.addTransaction(uid, draft),
      updateTransaction: (before, draft) => store.updateTransaction(uid, before, draft),
      deleteTransaction: (before) => store.deleteTransaction(uid, before),
      createAccount: (fields) => store.createAccount(uid, fields, accounts.length),
      updateAccount: (account, patch) => store.updateAccount(uid, account, patch),
      planImport: (text) => planWalletImport(text, { accounts, categories }, todayISO()),
      applyImport: (plan) => store.applyImport(uid, plan),
      recalculate: () => store.recalculateBalances(uid),
      budgets: (mine && live.budgets) || [],
      saveBudget: (fields) => store.saveBudget(uid, fields),
      deleteBudget: (categoryId) => store.deleteBudget(uid, categoryId),
      goals: (mine && live.goals) || [],
      saveGoal: (goal, fields) => store.saveGoal(uid, goal, fields),
      moveGoalMoney: (goal, entry) => store.moveGoalMoney(uid, goal, entry),
      setGoalStatus: (goal, status) => store.setGoalStatus(uid, goal, status),
      deleteGoal: (goal) => store.deleteGoal(uid, goal),
      recurring: (mine && live.recurring) || [],
      saveRule: (rule, fields) => store.saveRule(uid, rule, fields),
      deleteRule: (rule) => store.deleteRule(uid, rule),
      postRule: (rule, dates, known) => store.postRule(uid, rule, dates, known),
      skipRule: (rule, date) => store.skipRule(uid, rule, date),
    }
  }, [uid, ready, setup, live, subscribeTransactions])

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}
