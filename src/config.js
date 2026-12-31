// App-wide settings. Single currency by design (DATABASE.md §0).
export const CURRENCY = 'PHP'
export const LOCALE = 'en-PH'

// Suggestions for an account's free-text type (DATABASE.md §2 accounts). Any text is allowed.
export const ACCOUNT_TYPE_SUGGESTIONS = ['Cash', 'Bank', 'E-wallet', 'Credit card', 'Savings', 'Investment']

// Where user data is stored.
// 'local'     = this browser's localStorage only (TESTING: no Firestore reads/writes, nothing synced).
// 'firestore' = Cloud Firestore (DATABASE.md). Override per machine with VITE_DATA_BACKEND in .env.local.
export const DATA_BACKEND = import.meta.env?.VITE_DATA_BACKEND ?? 'local'
