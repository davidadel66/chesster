import { useEffect, useRef, useState } from 'react'
import { defaultPieces } from 'react-chessboard'
import type { Connection } from '../account/connections'
import { prefersReducedMotion } from '../motion'

/** Small pieces of the Profile page (`#/profile`): icons, the sites' marks, a count-up number. */

/** Counts up to `to` (ease-out, ~0.9 s) from where it was; reduced motion shows the number at once. */
export function CountUp({ to, ms = 900 }: { to: number; ms?: number }) {
  const reduced = prefersReducedMotion()
  const [n, setN] = useState(() => (reduced ? to : 0))
  const from = useRef(n)
  useEffect(() => {
    if (reduced) {
      from.current = to
      return
    }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms)
      const v = Math.round(a + (to - a) * (1 - Math.pow(1 - k, 3)))
      from.current = v
      setN(v)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, ms, reduced])
  return <>{(reduced ? to : n).toLocaleString('en-US')}</>
}

/** A site's mark: Lichess a dark tile with a knight, Chess.com a green tile with a pawn (react-chessboard's pieces). */
export function SiteMark({ site, size = 40 }: { site: Connection['platform']; size?: number }) {
  const piece = site === 'lichess' ? defaultPieces.wN : defaultPieces.wP
  return (
    <span className={`pf-mark pf-mark-${site}`} style={{ width: size, height: size }} aria-hidden="true">
      {piece({ svgStyle: { width: size * 0.78, height: size * 0.78 } })}
    </span>
  )
}

export function Piece({ code, size }: { code: string; size: number }) {
  return <span className="pf-piece">{defaultPieces[code]({ svgStyle: { width: size, height: size } })}</span>
}

export function Spinner() {
  return <span className="pf-spin" aria-hidden="true" />
}

/**
 * Google's standard-colour "G", as Google's own button bundle draws it (48×48). Its colours are the `--google-*`
 * tokens; never recoloured, never shown without the button (see `GoogleButton`).
 */
export function GoogleLogo() {
  return (
    <svg className="pf-google-logo" viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path className="pf-g-red" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path className="pf-g-blue" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path className="pf-g-yellow" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path className="pf-g-green" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

