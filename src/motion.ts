/** Whether the user asks for reduced motion. Read it when needed: the preference can change while the page is open. */
export const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches
