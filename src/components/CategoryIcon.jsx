import {
  ArrowLeftRight,
  Banknote,
  Bus,
  Car,
  ChartLine,
  CircleHelp,
  Ellipsis,
  House,
  Landmark,
  Monitor,
  PartyPopper,
  ShoppingBag,
  Tag,
  Utensils,
  Wallet,
} from 'lucide-react'
import { groupOf } from '../lib/transactions.js'
import { categoryColor } from '../data/seed.js'

// Icon names stored on categories/accounts (seed.js) → lucide components.
const ICONS = {
  utensils: Utensils,
  'shopping-bag': ShoppingBag,
  house: House,
  bus: Bus,
  car: Car,
  'party-popper': PartyPopper,
  monitor: Monitor,
  landmark: Landmark,
  'chart-line': ChartLine,
  banknote: Banknote,
  ellipsis: Ellipsis,
  'circle-help': CircleHelp,
  wallet: Wallet,
  tag: Tag,
}

// Light fills (Income yellow, Shopping sky, Unknown grey) get a dark glyph so it stays readable.
const isLight = (hex) => {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [n >> 16, (n >> 8) & 255, n & 255]
  return 0.299 * r + 0.587 * g + 0.114 * b > 170
}

/** Round icon for a record, filled with its category group's Wallet colour; ⇄ on grey for transfers. */
export default function CategoryIcon({ record, categoryById, size = 'size-10' }) {
  if (record.type === 'transfer') {
    return (
      <span className={`flex ${size} shrink-0 items-center justify-center rounded-full bg-muted text-foreground`} aria-hidden="true">
        <ArrowLeftRight className="size-4" />
      </span>
    )
  }
  const group = groupOf(categoryById, record.categoryId)
  const Icon = ICONS[group?.icon] ?? Tag
  const color = categoryColor(group?.name ?? 'Unknown', Math.floor((group?.order ?? 0) / 100))
  return (
    <span
      className={`flex ${size} shrink-0 items-center justify-center rounded-full ${isLight(color) ? 'text-ink' : 'text-white'}`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      <Icon className="size-4" />
    </span>
  )
}
