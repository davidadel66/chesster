/** Whether the user asks for reduced motion. Read it when needed: the preference can change while the page is open. */
export const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** A piece's slide on the board when it isn't told otherwise (react-chessboard's own `animationDurationInMs`). */
export const BOARD_SLIDE_MS = 300
