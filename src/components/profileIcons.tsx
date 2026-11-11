import type { ReactNode } from 'react'

/** The Profile page's line icons (16×16, currentColor). */
const svg = (body: ReactNode, size = 14) => (
  <svg viewBox="0 0 16 16" width={size} height={size} aria-hidden="true">
    {body}
  </svg>
)
const stroke = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const Icon = {
  check: svg(<path d="M3 8.5l3 3 7-7" {...stroke} strokeWidth="2" />),
  cross: svg(<path d="M4 4l8 8M12 4l-8 8" {...stroke} strokeWidth="2" />),
  flame: svg(
    <path d="M8 1.5c.5 2.5 3.5 3.8 3.5 7.3A3.5 3.5 0 0 1 8 12.3a3.5 3.5 0 0 1-3.5-3.5c0-1.6.8-2.6 1.6-3.4.1 1.2.7 2 1.4 2.3C7.2 5.6 7.4 3.4 8 1.5z" fill="currentColor" />,
    16,
  ),
  sync: svg(
    <>
      <path d="M13 6.5A5 5 0 0 0 3.6 5M3 9.5A5 5 0 0 0 12.4 11" {...stroke} strokeWidth="1.6" />
      <path d="M3.2 2.3v3h3M12.8 13.7v-3h-3" {...stroke} strokeWidth="1.6" />
    </>,
  ),
  mail: svg(
    <>
      <rect x="1.5" y="3.5" width="13" height="9" rx="1.5" {...stroke} strokeWidth="1.4" />
      <path d="M2 4.5l6 4.5 6-4.5" {...stroke} strokeWidth="1.4" />
    </>,
    18,
  ),
  arrow: svg(<path d="M3 8h10M9 4l4 4-4 4" {...stroke} strokeWidth="1.6" />),
  dots: svg(
    <>
      <circle cx="3.5" cy="8" r="1.4" fill="currentColor" />
      <circle cx="8" cy="8" r="1.4" fill="currentColor" />
      <circle cx="12.5" cy="8" r="1.4" fill="currentColor" />
    </>,
    16,
  ),
}
