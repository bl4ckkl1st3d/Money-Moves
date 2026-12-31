import { useEffect, useState } from 'react'
import useData from './useData.js'

const EMPTY = []

/**
 * Live list of transactions dated on/after `startISO` (newest first). Only the period on screen is read.
 * With `keepPrevious`, while a new start is loading it keeps returning the previous list
 * (`stale: true`, `dataStart` = the start that list belongs to) instead of an empty one.
 */
export default function usePeriodTransactions(startISO, { keepPrevious = false } = {}) {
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
  if (keepPrevious && !current && state.start !== null && !state.error) {
    return { transactions: state.transactions, loading: true, stale: true, dataStart: state.start, error: null }
  }
  return {
    stale: false,
    dataStart: current ? state.start : null,
    transactions: current ? state.transactions : EMPTY,
    loading: !current,
    error: current ? state.error : null,
  }
}
