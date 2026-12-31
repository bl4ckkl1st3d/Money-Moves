import { ChevronDown } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { categoryColor } from '../data/seed.js'

/**
 * Multi-select category filter: a checkbox per group (ticks all its subcategories; shows a dash
 * when only some are ticked) and per subcategory. `value` is an array of category ids; empty = all.
 */
export default function CategoryFilter({ id, categories, value, onChange }) {
  const selected = new Set(value)
  const groups = categories.filter((c) => !c.parentId)
  const subsOf = (g) => categories.filter((c) => c.parentId === g.id)
  const familyOf = (g) => [g.id, ...subsOf(g).map((c) => c.id)]

  const toggle = (ids, on) => {
    const next = new Set(selected)
    ids.forEach((i) => (on ? next.add(i) : next.delete(i)))
    onChange([...next])
  }

  const summary =
    value.length === 0
      ? 'All categories'
      : (() => {
          // Name whole groups when they're fully ticked, otherwise count.
          const full = groups.filter((g) => familyOf(g).every((i) => selected.has(i)))
          const loose = value.filter((i) => !full.some((g) => familyOf(g).includes(i))).length
          if (full.length === 1 && !loose) return full[0].name
          return `${value.length} categor${value.length === 1 ? 'y' : 'ies'}`
        })()

  return (
    <Popover>
      <PopoverTrigger
        id={id}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-md border bg-transparent px-3 text-left text-body outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring dark:bg-input/30"
      >
        <span className="truncate">{summary}</span>
        <ChevronDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] min-w-64 p-0">
        <div className="flex h-10 items-center justify-between border-b px-4">
          <button type="button" className="text-label font-extrabold text-up uppercase hover:underline" onClick={() => onChange(categories.map((c) => c.id))}>
            Select all
          </button>
          <button type="button" className="text-label font-extrabold text-muted-foreground uppercase hover:underline disabled:opacity-50" disabled={!value.length} onClick={() => onChange([])}>
            Clear
          </button>
        </div>
        <ul className="max-h-80 overflow-y-auto py-2" aria-label="Categories">
          {groups.map((g) => {
            const family = familyOf(g)
            const ticked = family.filter((i) => selected.has(i)).length
            return (
              <li key={g.id}>
                <label className="flex h-10 cursor-pointer items-center gap-2 px-4 font-semibold hover:bg-muted">
                  <input
                    type="checkbox"
                    className="size-4 accent-accent"
                    checked={ticked === family.length}
                    ref={(el) => el && (el.indeterminate = ticked > 0 && ticked < family.length)}
                    onChange={(e) => toggle(family, e.target.checked)}
                  />
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: categoryColor(g, Math.floor((g.order ?? 0) / 100)) }} aria-hidden="true" />
                  <span className="truncate">{g.name}</span>
                </label>
                <ul>
                  {subsOf(g).map((c) => (
                    <li key={c.id}>
                      <label className="flex h-8 cursor-pointer items-center gap-2 pr-4 pl-10 hover:bg-muted">
                        <input type="checkbox" className="size-4 accent-accent" checked={selected.has(c.id)} onChange={(e) => toggle([c.id], e.target.checked)} />
                        <span className="truncate">{c.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </li>
            )
          })}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
