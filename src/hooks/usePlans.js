// Plan-page hooks shared by the Plan panels and the dashboard cards.
import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import useData from './useData.js'
import usePeriodTransactions from './usePeriodTransactions.js'
import { budgetStatus, familyOf, suggestionStart } from '../lib/budgets.js'
import { formatDate, todayISO } from '../lib/format.js'

/** Budgets for this month, with the records reaching back far enough for suggestions. */
export function useBudgets() {
  const data = useData()
  const today = todayISO()
  const { transactions, loading } = usePeriodTransactions(suggestionStart(today))
  const status = useMemo(() => budgetStatus(data.budgets, transactions, data.categories, today), [data.budgets, transactions, data.categories, today])
  return { status, transactions, loading: loading || data.status !== 'ready', today }
}

/** Records for a budget's category (and subcategories), this month, all accounts. */
export function useOpenBudgetRecords() {
  const navigate = useNavigate()
  const { categories } = useData()
  return (row, month) =>
    navigate('/records', {
      state: {
        period: { unit: 'month', start: month.start, end: month.end },
        filters: { type: 'expense', categoryIds: [...familyOf(row.category.id, categories)], accountIds: [] },
      },
    })
}

/** Confirm (post) or skip one occurrence of an "ask me first" rule. */
export function useDueActions() {
  const { postRule, skipRule } = useData()
  return {
    confirm: (rule, date) => {
      postRule(rule, [date]).catch((err) => toast.error(`Couldn't add it: ${err.message}`))
      toast.success(`${rule.template.note} added`)
    },
    skip: (rule, date) => {
      skipRule(rule, date).catch((err) => toast.error(`Couldn't skip: ${err.message}`))
      toast.success(`${rule.template.note} skipped for ${formatDate(date)}`)
    },
  }
}

