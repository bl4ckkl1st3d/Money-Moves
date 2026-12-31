import { DataContext } from './data-context.js'
import useAuth from '../hooks/useAuth.js'
import useLocalStore, { loadDb } from '../data/useLocalStore.js'

/**
 * TESTING MODE (config.js DATA_BACKEND = 'local'): no Firestore reads or writes.
 * Data lives in this browser's localStorage, one key per signed-in Google account.
 * Render with key={uid} so switching accounts starts a fresh store.
 */
export default function LocalDataProvider({ children }) {
  const { user } = useAuth()
  const storageKey = `money-moves:v2:${user?.uid ?? 'anonymous'}`
  const value = useLocalStore({ initial: () => loadDb(storageKey), storageKey })
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}
