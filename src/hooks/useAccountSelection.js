import { useMemo, useState } from 'react'

// Which accounts the Dashboard and Forecast show (shared). Default: the first account; remembered on this device.
const SELECTION_KEY = 'mm-dashboard-accounts'
export default function useAccountSelection(accounts) {
  const [stored, setStored] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(SELECTION_KEY)) ?? null
    } catch {
      return null
    }
  })
  // Drop ids of deleted/archived accounts; fall back to the first account.
  const selected = useMemo(() => {
    const ids = (stored ?? []).filter((id) => accounts.some((a) => a.id === id))
    return new Set(ids.length ? ids : accounts.slice(0, 1).map((a) => a.id))
  }, [stored, accounts])

  const save = (ids) => {
    setStored(ids)
    try {
      localStorage.setItem(SELECTION_KEY, JSON.stringify(ids))
    } catch {
      /* private mode: selection just isn't remembered */
    }
  }
  const toggle = (id) => {
    const next = new Set(selected)
    if (next.has(id)) {
      if (next.size === 1) return // always show at least one account
      next.delete(id)
    } else next.add(id)
    save([...next])
  }
  const selectAll = () => save(accounts.every((a) => selected.has(a.id)) ? accounts.slice(0, 1).map((a) => a.id) : accounts.map((a) => a.id))
  return { selected, toggle, selectAll }
}
