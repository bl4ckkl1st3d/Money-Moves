import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowLeft, ArrowRight, EyeOff, GripVertical } from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

// Masonry (md and up): the grid has 8px rows and no row gap; each card spans as many rows as its own
// height + a 16px gap, so cards stack under shorter ones instead of leaving the row's empty space.
const ROW = 8
const GAP = 16
const WIDE = '(min-width: 768px)'
const subscribeWide = (cb) => {
  const mq = window.matchMedia(WIDE)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE).matches, () => false)

/** Rows this card should span, from its natural height (re-measured whenever it resizes). */
function useRowSpan(enabled) {
  const ref = useRef(null)
  const [span, setSpan] = useState(null)
  useEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const measure = () => setSpan(Math.ceil((el.getBoundingClientRect().height + GAP) / ROW))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [enabled])
  return [ref, enabled ? span : null]
}

const iconButton =
  'flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30'

function SortableCard({ id, title, editing, index, count, onMove, onHide, masonry, children }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !editing })
  const [measureRef, span] = useRowSpan(masonry)
  return (
    <div
      ref={setNodeRef}
      data-card={id}
      style={{ transform: CSS.Translate.toString(transform), transition, gridRowEnd: span ? `span ${span}` : undefined }}
      className={`min-w-0 ${masonry ? '' : 'flex flex-col'} ${isDragging ? 'relative z-30 opacity-90' : ''}`}
    >
      {/* In masonry mode this wrapper keeps its natural height (it's what gets measured). */}
      <div ref={measureRef} className={masonry ? 'flex flex-col' : 'contents'}>
      {editing && (
        <div className="mb-2 flex h-10 items-center gap-1 rounded-md border-2 border-dashed border-accent bg-surface px-1">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={`Drag ${title}`}
            className={`${iconButton} cursor-grab touch-none active:cursor-grabbing`}
          >
            <GripVertical className="size-4" aria-hidden="true" />
          </button>
          <span className="min-w-0 flex-1 truncate font-semibold">{title}</span>
          <button type="button" className={iconButton} aria-label={`Move ${title} earlier`} disabled={index === 0} onClick={() => onMove(index, index - 1)}>
            <ArrowLeft className="size-4" aria-hidden="true" />
          </button>
          <button type="button" className={iconButton} aria-label={`Move ${title} later`} disabled={index === count - 1} onClick={() => onMove(index, index + 1)}>
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
          <button type="button" className={iconButton} aria-label={`Hide ${title}`} onClick={() => onHide(id)}>
            <EyeOff className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
      {/* While editing, the card itself is inert so a drag never clicks a chart or a record. */}
      <div className={`grid flex-1 ${editing ? 'pointer-events-none select-none opacity-70' : ''}`} inert={editing || undefined}>
        {children}
      </div>
      </div>
    </div>
  )
}

/**
 * Dashboard card grid that can be rearranged. `cards` is [{ id, title, node }] in display order.
 * Drag by the grip (mouse, touch after a short press, or keyboard: Space then arrows), or use ← →.
 */
export default function EditableGrid({ cards, editing, className, onReorder, onHide }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const masonry = useWide()
  const ids = cards.map((c) => c.id)
  const move = (from, to) => onReorder(arrayMove(ids, from, to))

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id) move(ids.indexOf(active.id), ids.indexOf(over.id))
      }}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <div className={className} style={masonry ? { gridAutoRows: `${ROW}px`, rowGap: 0 } : undefined}>
          {cards.map((c, i) => (
            <SortableCard key={c.id} id={c.id} title={c.title} editing={editing} index={i} count={cards.length} onMove={move} onHide={onHide} masonry={masonry}>
              {c.node}
            </SortableCard>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}
