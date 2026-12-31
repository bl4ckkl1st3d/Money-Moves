// Animation helpers. Everything decorative checks this first.
export const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)

// Chart draw-in timing, shared so the dashboard charts move together.
export const CHART_ANIMATION = { animationBegin: 0, animationDuration: 900, animationEasing: 'ease-out' }
