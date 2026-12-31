import { clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Teach tailwind-merge our custom type scale (index.css @theme --text-*), otherwise it reads
// `text-label` as a colour, keeps shadcn's `text-sm` alongside it, and the wrong size wins.
const twMerge = extendTailwindMerge({
  extend: { theme: { text: ['label', 'body', 'display', 'figure', 'hero'] } },
})

// Merge conditional class names, letting later Tailwind classes win over earlier ones
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}
