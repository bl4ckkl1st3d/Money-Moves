import { NavLink } from 'react-router-dom'
import { NAV_ITEMS } from './nav-items.js'

// Mobile only: on md+ the same items live in the top bar.
export default function BottomNav() {
  return (
    <nav aria-label="Main" className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t bg-surface md:hidden">
      <ul className="grid grid-cols-5">
        {NAV_ITEMS.filter((i) => i.mobile).map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-1 text-label font-extrabold tracking-normal transition-colors ${
                  isActive ? 'text-up' : 'text-muted-foreground active:text-foreground'
                }`
              }
            >
              <Icon className="size-6" aria-hidden="true" />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
