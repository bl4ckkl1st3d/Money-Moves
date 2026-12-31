import { useMemo, useState } from 'react'

// Order and visibility of the dashboard cards, remembered on this device.
// Stored as { order: [...ids], hidden: [...ids] }. Ids not in `allIds` are dropped; new cards
// (added in a later version) are appended, so they always show up.
const KEY = 'mm-dashboard-layout'

const read = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {}
  } catch {
    return {}
  }
}

export default function useDashboardLayout(allIds) {
  const [stored, setStored] = useState(read)

  const layout = useMemo(() => {
    const known = new Set(allIds)
    const order = (stored.order ?? []).filter((id) => known.has(id))
    for (const id of allIds) if (!order.includes(id)) order.push(id)
    const hidden = (stored.hidden ?? []).filter((id) => known.has(id))
    return { order, hidden, visible: order.filter((id) => !hidden.includes(id)) }
  }, [stored, allIds])

  const save = (next) => {
    setStored(next)
    try {
      localStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      /* not remembered */
    }
  }

  return {
    ...layout,
    setOrder: (order) => save({ order, hidden: layout.hidden }),
    hide: (id) => save({ order: layout.order, hidden: [...layout.hidden, id] }),
    show: (id) => save({ order: layout.order, hidden: layout.hidden.filter((h) => h !== id) }),
    reset: () => save({}),
    isCustom: Boolean(stored.order?.length || stored.hidden?.length),
  }
}
