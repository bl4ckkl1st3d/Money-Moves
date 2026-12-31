// Every Firestore read/write for user data (DATABASE.md §1.6). Components never import firebase/firestore.
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore'
import { db } from '../lib/firebase.js'
import { todayISO, toCentavos } from '../lib/format.js'
import { balanceDelta, computeBalances, validateTransaction } from './ledger.js'
import { DEFAULT_ACCOUNT_ID, defaultAccount, seedCategories, slug } from './seed.js'
import { budgetFields, goalEntry, goalFields, goalStatusFor, ruleFields } from './plans.js'
import { nextAfter, recordFor } from '../lib/recurring.js'

export const SCHEMA_VERSION = 2
const MAX_BATCH = 400 // Firestore allows 500 writes per batch; leave headroom

const userRef = (uid) => doc(db, 'users', uid)
const col = (uid, name) => collection(db, 'users', uid, name)
const ref = (uid, name, id) => doc(db, 'users', uid, name, id)
const withId = (snap) => ({ id: snap.id, ...snap.data() })
const strip = (obj) => {
  const copy = { ...obj }
  delete copy.id
  return copy
}

/** Commit many writes in chunks. `ops` are functions (batch) => void. */
async function commitInChunks(ops) {
  for (let i = 0; i < ops.length; i += MAX_BATCH) {
    const batch = writeBatch(db)
    ops.slice(i, i + MAX_BATCH).forEach((op) => op(batch))
    await batch.commit()
  }
}

/* ------------------------------------------------------------------ setup & v1 migration (§9) */

/** Makes sure the user doc, categories and the starting account exist; migrates v1 records once. */
export async function ensureSetup(uid, user) {
  const snap = await getDoc(userRef(uid))
  if ((snap.data()?.schemaVersion ?? 0) >= SCHEMA_VERSION) return

  const today = todayISO()
  const categories = seedCategories()
  const ops = []

  // v1 records: { type, amount (float pesos), category (name), note, date }
  const v1 = (await getDocs(col(uid, 'transactions'))).docs.filter((d) => typeof d.data().accountId !== 'string')
  const nameToId = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]))
  // v1 allowed amount 0 and had no date checks; v2 rules would reject those, failing the whole batch. Skip them.
  const usable = v1.filter((d) => Number(d.data().amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(d.data().date ?? '') && ['income', 'expense'].includes(d.data().type))
  const migrated = usable.map((d) => {
    const t = d.data()
    let categoryId = nameToId.get(String(t.category ?? '').toLowerCase())
    if (!categoryId) {
      categoryId = `cat_${slug(t.category || 'other')}`
      const c = { id: categoryId, name: t.category || 'Other', parentId: null, kind: t.type === 'income' ? 'income' : 'expense', icon: 'tag', order: 9000 + categories.length, archived: false }
      categories.push(c)
      nameToId.set(c.name.toLowerCase(), c.id)
    }
    return { id: d.id, type: t.type, amount: toCentavos(Number(t.amount).toFixed(2)), date: t.date, time: null, accountId: DEFAULT_ACCOUNT_ID, toAccountId: null, categoryId, note: t.note ?? '' }
  })

  const account = defaultAccount(migrated.at(-1)?.date ?? today)
  account.balance = computeBalances([account], migrated)[DEFAULT_ACCOUNT_ID]

  categories.forEach((c) => ops.push((b) => b.set(ref(uid, 'categories', c.id), strip(c), { merge: true })))
  const existingCash = await getDoc(ref(uid, 'accounts', DEFAULT_ACCOUNT_ID))
  if (!existingCash.exists()) {
    ops.push((b) => b.set(ref(uid, 'accounts', DEFAULT_ACCOUNT_ID), { ...strip(account), createdAt: serverTimestamp(), updatedAt: serverTimestamp() }))
  }
  migrated.forEach((t) => ops.push((b) => b.set(ref(uid, 'transactions', t.id), { ...strip(t), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
  ops.push((b) =>
    b.set(userRef(uid), {
      displayName: user?.displayName ?? '',
      currency: 'PHP',
      locale: 'en-PH',
      weekStartsOn: 0,
      schemaVersion: SCHEMA_VERSION,
      createdAt: serverTimestamp(),
    }),
  )
  await commitInChunks(ops)
}

/* ------------------------------------------------------------------ live listeners */

export const listenUser = (uid, onData, onError) => onSnapshot(userRef(uid), (s) => onData(s.data() ?? null), onError)

export const listenAccounts = (uid, onData, onError) =>
  onSnapshot(query(col(uid, 'accounts'), orderBy('order')), (s) => onData(s.docs.map(withId)), onError)

export const listenCategories = (uid, onData, onError) =>
  onSnapshot(query(col(uid, 'categories'), orderBy('order')), (s) => onData(s.docs.map(withId)), onError)

export const listenBudgets = (uid, onData, onError) => onSnapshot(col(uid, 'budgets'), (s) => onData(s.docs.map(withId)), onError)
export const listenGoals = (uid, onData, onError) => onSnapshot(col(uid, 'goals'), (s) => onData(s.docs.map(withId)), onError)
export const listenRecurring = (uid, onData, onError) => onSnapshot(col(uid, 'recurring'), (s) => onData(s.docs.map(withId)), onError)

/** Transactions dated on/after `startISO` (DATABASE.md §3: only the period on screen is read). */
export const listenTransactionsSince = (uid, startISO, onData, onError) =>
  onSnapshot(
    query(col(uid, 'transactions'), where('date', '>=', startISO), orderBy('date', 'desc')),
    (s) => onData(s.docs.map(withId)),
    onError,
  )

/* ------------------------------------------------------------------ transactions (§4) */

const txFields = (t) => ({
  type: t.type,
  amount: t.amount,
  date: t.date,
  time: t.time || null,
  accountId: t.accountId,
  toAccountId: t.type === 'transfer' ? t.toAccountId : null,
  categoryId: t.type === 'transfer' ? null : t.categoryId,
  note: (t.note ?? '').trim(),
  ...(t.recurringId ? { recurringId: t.recurringId } : {}),
})

const applyBalances = (batch, uid, delta) =>
  Object.entries(delta).forEach(([accountId, v]) =>
    batch.update(ref(uid, 'accounts', accountId), { balance: increment(v), updatedAt: serverTimestamp() }),
  )

function check(tx) {
  const err = validateTransaction(tx)
  if (err) throw new Error(err)
}

export async function addTransaction(uid, draft) {
  const tx = txFields(draft)
  check(tx)
  const batch = writeBatch(db)
  batch.set(doc(col(uid, 'transactions')), { ...tx, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  applyBalances(batch, uid, balanceDelta(null, tx))
  return batch.commit()
}

/** `before` is the record as currently stored (from the live listener), so this works offline. */
export async function updateTransaction(uid, before, draft) {
  const tx = txFields(draft)
  check(tx)
  const batch = writeBatch(db)
  batch.set(ref(uid, 'transactions', before.id), { ...tx, createdAt: before.createdAt ?? serverTimestamp(), updatedAt: serverTimestamp() })
  applyBalances(batch, uid, balanceDelta(before, tx))
  return batch.commit()
}

export async function deleteTransaction(uid, before) {
  const batch = writeBatch(db)
  batch.delete(ref(uid, 'transactions', before.id))
  applyBalances(batch, uid, balanceDelta(before, null))
  return batch.commit()
}

/* ------------------------------------------------------------------ accounts */

export async function createAccount(uid, { name, type, openingBalance = 0 }, order) {
  const batch = writeBatch(db)
  batch.set(doc(col(uid, 'accounts')), {
    name: name.trim(),
    type: (type || 'Cash').trim(),
    openingBalance,
    openingDate: todayISO(),
    balance: openingBalance,
    icon: 'wallet',
    order,
    archived: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  return batch.commit()
}

/** Rename / retype / change opening balance (the stored balance moves by the same difference). */
export async function updateAccount(uid, account, { name, type, openingBalance, archived }) {
  const batch = writeBatch(db)
  const patch = { updatedAt: serverTimestamp() }
  if (name !== undefined) patch.name = name.trim()
  if (type !== undefined) patch.type = type.trim()
  if (archived !== undefined) patch.archived = archived
  if (openingBalance !== undefined && openingBalance !== account.openingBalance) {
    patch.openingBalance = openingBalance
    patch.balance = increment(openingBalance - (account.openingBalance ?? 0))
  }
  batch.update(ref(uid, 'accounts', account.id), patch)
  return batch.commit()
}

/* ------------------------------------------------------------------ budgets, goals, recurring */

export async function saveBudget(uid, fields) {
  const b = budgetFields(fields, todayISO())
  const batch = writeBatch(db)
  batch.set(ref(uid, 'budgets', b.categoryId), { ...b, updatedAt: serverTimestamp() })
  return batch.commit()
}

export const deleteBudget = (uid, categoryId) => deleteDoc(ref(uid, 'budgets', categoryId))

export async function saveGoal(uid, goal, fields) {
  const g = goalFields(fields)
  const batch = writeBatch(db)
  if (goal) batch.update(ref(uid, 'goals', goal.id), { ...g, status: goalStatusFor({ ...goal, ...g }, goal.saved ?? 0), updatedAt: serverTimestamp() })
  else batch.set(doc(col(uid, 'goals')), { ...g, saved: 0, status: 'active', log: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  return batch.commit()
}

/** Add (amount > 0) or take out (amount < 0) money; `goal` is the live copy, used for the status. */
export async function moveGoalMoney(uid, goal, entry) {
  const e = goalEntry(entry, `e_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`)
  const batch = writeBatch(db)
  batch.update(ref(uid, 'goals', goal.id), {
    saved: increment(e.amount),
    status: goalStatusFor(goal, (goal.saved ?? 0) + e.amount),
    log: arrayUnion(e),
    updatedAt: serverTimestamp(),
  })
  return batch.commit()
}

export async function setGoalStatus(uid, goal, status) {
  const batch = writeBatch(db)
  batch.update(ref(uid, 'goals', goal.id), { status: status === 'active' ? goalStatusFor({ ...goal, status }, goal.saved ?? 0) : status, updatedAt: serverTimestamp() })
  return batch.commit()
}

export const deleteGoal = (uid, goal) => deleteDoc(ref(uid, 'goals', goal.id))

export async function saveRule(uid, rule, fields) {
  const r = ruleFields(fields, todayISO())
  const batch = writeBatch(db)
  if (rule) batch.set(ref(uid, 'recurring', rule.id), { ...r, updatedAt: serverTimestamp() })
  else batch.set(doc(col(uid, 'recurring')), { ...r, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
  return batch.commit()
}

export const deleteRule = (uid, rule) => deleteDoc(ref(uid, 'recurring', rule.id))

/**
 * Posts occurrences with fixed IDs ({ruleId}_{date}) and moves nextDate, in one batch (DATABASE.md §5).
 * `known` is the set of record IDs already loaded, so a second device doesn't re-post them.
 */
export async function postRule(uid, rule, dates, known = new Set()) {
  if (!dates.length) return
  const batch = writeBatch(db)
  for (const date of dates) {
    const tx = recordFor(rule, date)
    if (known.has(tx.id)) continue
    batch.set(ref(uid, 'transactions', tx.id), { ...txFields(tx), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    applyBalances(batch, uid, balanceDelta(null, tx))
  }
  const nextDate = nextAfter(rule, dates.at(-1))
  batch.update(ref(uid, 'recurring', rule.id), { nextDate, active: nextDate ? rule.active : false, updatedAt: serverTimestamp() })
  return batch.commit()
}

export async function skipRule(uid, rule, date) {
  const nextDate = nextAfter(rule, date)
  const batch = writeBatch(db)
  batch.update(ref(uid, 'recurring', rule.id), { nextDate, active: nextDate ? rule.active : false, updatedAt: serverTimestamp() })
  return batch.commit()
}

/* ------------------------------------------------------------------ repair & import */

/** Settings → Recalculate totals: rebuilds every account balance from all transactions (one full read). */
export async function recalculateBalances(uid) {
  const [accounts, txs] = await Promise.all([getDocs(col(uid, 'accounts')), getDocs(col(uid, 'transactions'))])
  const list = accounts.docs.map(withId)
  const balances = computeBalances(list, txs.docs.map(withId))
  await commitInChunks(
    list
      .filter((a) => a.balance !== balances[a.id])
      .map((a) => (b) => b.update(ref(uid, 'accounts', a.id), { balance: balances[a.id], updatedAt: serverTimestamp() })),
  )
  return { accounts: list.length, records: txs.size }
}

/** Writes a planWalletImport() result, then recalculates balances (so re-importing never double-counts). */
export async function applyImport(uid, plan) {
  const ops = []
  plan.newAccounts.forEach((a) => ops.push((b) => b.set(ref(uid, 'accounts', a.id), { ...strip(a), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })))
  plan.newCategories.forEach((c) => ops.push((b) => b.set(ref(uid, 'categories', c.id), strip(c))))
  plan.transactions.forEach((t) =>
    ops.push((b) => b.set(ref(uid, 'transactions', t.id), { ...txFields(t), createdAt: serverTimestamp(), updatedAt: serverTimestamp() })),
  )
  await commitInChunks(ops)
  return recalculateBalances(uid)
}
