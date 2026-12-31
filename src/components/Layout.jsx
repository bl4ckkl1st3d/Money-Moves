import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Toaster } from '@/components/ui/sonner'
import AccountMenu from './AccountMenu.jsx'
import BottomNav from './BottomNav.jsx'
import RecordSheet from './RecordSheet.jsx'
import ThemeToggle from './ThemeToggle.jsx'
import { NAV_ITEMS } from './nav-items.js'
import useRecurringPoster from '../hooks/useRecurringPoster.js'

const recordButton = 'bg-accent text-ink hover:bg-accent/90 font-semibold'

export default function Layout() {
  const { pathname } = useLocation()
  useRecurringPoster() // adds due recurring records (DATABASE.md §5)
  const [sheet, setSheet] = useState({ open: false, record: null })
  const openRecord = (record = null) => setSheet({ open: true, record })
  const title = NAV_ITEMS.find((i) => i.to === pathname)?.label ?? 'Money Moves'

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="pt-safe sticky top-0 z-20 border-b bg-surface">
        <div className="flex h-14 items-center gap-2 px-4 md:h-16 md:gap-4">
          <img src="/icon.svg" alt="Money Moves" className="size-10 shrink-0 rounded-md" />

          {/* Mobile: page title. Desktop: full nav. */}
          <h1 className="min-w-0 flex-1 truncate font-display text-body font-extrabold md:hidden">{title}</h1>
          <nav aria-label="Main" className="hidden flex-1 md:block">
            <ul className="flex items-center gap-2">
              {NAV_ITEMS.map(({ to, label }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={to === '/'}
                    className={({ isActive }) =>
                      `flex h-10 items-center rounded-md px-4 transition-colors ${
                        isActive ? 'bg-accent font-semibold text-ink' : 'text-foreground hover:bg-muted'
                      }`
                    }
                  >
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <Button className={`hidden h-10 px-4 text-body md:inline-flex ${recordButton}`} onClick={() => openRecord()}>
            <Plus className="size-4" /> Record
          </Button>
          <Button size="icon-lg" className={`md:hidden ${recordButton}`} onClick={() => openRecord()} aria-label="Record">
            <Plus className="size-6" />
          </Button>
          <ThemeToggle />
          <AccountMenu />
        </div>
      </header>

      {/* pb-24 leaves room for the fixed bottom nav on mobile */}
      <main className="w-full flex-1 px-4 pt-4 pb-24 md:pb-8">
        <Outlet context={{ openRecord }} />
      </main>

      <BottomNav />
      <RecordSheet open={sheet.open} record={sheet.record} onOpenChange={(open) => setSheet((s) => ({ ...s, open }))} />
      <Toaster position="top-center" />
    </div>
  )
}
