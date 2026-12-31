import { FileUp, LayoutDashboard, ListOrdered, Target, TrendingUp } from 'lucide-react'

// Single source for the desktop top bar and the phone bottom nav (`mobile: false` = top bar + account menu only).
export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, mobile: true },
  { to: '/records', label: 'Records', icon: ListOrdered, mobile: true },
  { to: '/plan', label: 'Plan', icon: Target, mobile: true },
  { to: '/forecast', label: 'Forecast', icon: TrendingUp, mobile: true },
  { to: '/imports', label: 'Imports', icon: FileUp, mobile: true },
]
