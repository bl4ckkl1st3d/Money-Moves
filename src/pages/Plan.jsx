import { useSearchParams } from 'react-router-dom'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { BudgetsPanel } from '../components/plan/Budgets.jsx'
import { RecurringPanel } from '../components/plan/Recurring.jsx'
import { GoalsPanel } from '../components/plan/Goals.jsx'

const PLAN_TABS = [
  { id: 'budgets', label: 'Budgets', Panel: BudgetsPanel },
  { id: 'recurring', label: 'Recurring', Panel: RecurringPanel },
  { id: 'goals', label: 'Goals', Panel: GoalsPanel },
]

/** Budgets, recurring records and savings goals. The tab lives in the URL (?tab=goals) so cards can link here. */
export default function Plan() {
  const [params, setParams] = useSearchParams()
  const tab = PLAN_TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'budgets'
  const setTab = (id) => {
    const next = new URLSearchParams(params)
    next.set('tab', id)
    setParams(next, { replace: true })
  }

  return (
    <Tabs value={tab} onValueChange={setTab} className="mx-auto flex w-full max-w-3xl flex-col gap-8">
      <TabsList className="h-10 w-full sm:w-fit">
        {PLAN_TABS.map((t) => (
          <TabsTrigger key={t.id} value={t.id} className="px-4 text-body">{t.label}</TabsTrigger>
        ))}
      </TabsList>
      {PLAN_TABS.map(({ id, Panel }) => (
        <TabsContent key={id} value={id}>
          <Panel />
        </TabsContent>
      ))}
    </Tabs>
  )
}
