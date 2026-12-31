import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import useData from './useData.js'
import { todayISO } from '../lib/format.js'
import { dueDates } from '../lib/recurring.js'

const RECHECK_MS = 60 * 60 * 1000 // the date can roll over while the app stays open

/**
 * DATABASE.md §5: posts every due occurrence of the active auto-post rules, on start and hourly.
 * Rules that ask for confirmation are left alone (they show as "Due" on the Plan page and dashboard).
 * Each rule+nextDate is tried once per session, so a failed write doesn't loop.
 */
export default function useRecurringPoster() {
  const { status, recurring, postRule } = useData()
  const tried = useRef(new Set())
  const latest = useRef({ recurring, postRule })

  useEffect(() => {
    latest.current = { recurring, postRule }
  })

  useEffect(() => {
    if (status !== 'ready') return
    const run = () => {
      const today = todayISO()
      let posted = 0
      for (const rule of latest.current.recurring) {
        if (!rule.autoPost) continue
        const dates = dueDates(rule, today)
        const key = `${rule.id}|${rule.nextDate}`
        if (!dates.length || tried.current.has(key)) continue
        tried.current.add(key)
        posted += dates.length
        latest.current.postRule(rule, dates).catch((err) => toast.error(`Couldn't add "${rule.template.note}": ${err.message}`))
      }
      if (posted) toast.success(`Added ${posted} recurring record${posted === 1 ? '' : 's'}`)
    }
    run()
    const timer = setInterval(run, RECHECK_MS)
    return () => clearInterval(timer)
  }, [status, recurring])
}
