// DEV-ONLY state gallery: renders the real Layout + pages with mock auth and an in-memory store, no Firebase.
// Open /?preview=populated|empty|loading|error|local&theme=light|dark
// `local` starts empty and persists to localStorage (key money-moves:v2:preview) like the real local backend.
// App.jsx only imports this when import.meta.env.DEV, so it never ships in a build.
import { useMemo } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthContext } from '../context/auth-context.js'
import { DataContext } from '../context/data-context.js'
import { AppRoutes } from '../routes.jsx'
import useLocalStore, { emptyDb, loadDb } from '../data/useLocalStore.js'
import { computeBalances } from '../data/ledger.js'
import { makeTransactions, mockAccounts, mockCategories } from './mockData.js'

const params = new URLSearchParams(window.location.search)
const theme = params.get('theme')
if (theme) document.documentElement.classList.toggle('dark', theme === 'dark')

const user = { uid: 'preview', displayName: 'Sam Rivera', email: 'sam@example.com', photoURL: null }

function initialDb(mode) {
  if (mode !== 'populated') return emptyDb()
  const accounts = mockAccounts()
  const transactions = makeTransactions()
  const balances = computeBalances(accounts, transactions)
  return { categories: mockCategories(), transactions, accounts: accounts.map((a) => ({ ...a, balance: balances[a.id] })) }
}

export default function Preview({ mode }) {
  const auth = useMemo(() => ({ user, loading: false, signInWithGoogle: async () => {}, signOut: async () => {} }), [])
  const storageKey = mode === 'local' ? 'money-moves:v2:preview' : undefined
  const data = useLocalStore({
    initial: () => (storageKey ? loadDb(storageKey) : initialDb(mode)),
    storageKey,
    status: mode === 'loading' ? 'loading' : mode === 'error' ? 'error' : 'ready',
    error: mode === 'error' ? new Error('preview error') : null,
  })

  return (
    <AuthContext.Provider value={auth}>
      <DataContext.Provider value={data}>
        <Routes>
          {AppRoutes}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </DataContext.Provider>
    </AuthContext.Provider>
  )
}
