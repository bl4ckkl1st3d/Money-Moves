import { useEffect, useState } from 'react'
import useData from './useData.js'

const EMPTY = []

/** Live list of transactions dated on/after `startISO` (newest first). Only the period on screen is read. */
export default function usePeriodTransactions(startISO) {
  const { subscribeTransactions, status } = useData()
  const [state, setState] = useState({ start: null, transactions: EMPTY, error: null })

  useEffect(() => {
    if (status !== 'ready') return
    return subscribeTransactions(
      startISO,
      (transactions) => setState({ start: startISO, transactions, error: null }),
      (error) => setState({ start: startISO, transactions: EMPTY, error }),
    )
  }, [startISO, subscribeTransactions, status])

  const current = state.start === startISO
  return {
    transactions: current ? state.transactions : EMPTY,
    loading: !current,
    error: current ? state.error : null,
  }
}
