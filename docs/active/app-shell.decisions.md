# Decisions: app-shell

## The app is "Chess Tree": live-demo landing, always-dark theme, one-screen two-column study layout, material indicators (David, 2026-10-03)
**Why:** The board is what you study, the landing shows the product working, and dark is David's preference; see spec §2 for each choice's reason.
**Date:** 2026-10-03

## Hash routing with a `useSyncExternalStore` hook, no router library
**Why:** Works on any static host; `?seed=` stays in `location.search`, so Practice e2e determinism is unchanged (`/?seed=42#/italian`).
**Date:** 2026-10-03

## A1: the `hashchange` listener scrolls to the top before notifying React
**Why:** §4.1 puts `scrollTo(0, 0)` in the subscribe listener; a route change is a new page, and the landing is taller than the study app.
**Date:** 2026-10-03

## A1: `brand-link` sits inside `.app-title`, before the h1
**Why:** §4.1 says "before the h1"; keeping it in the title group keeps the header's flex layout (title left, switchers right) unchanged until the A2 restyle.
**Date:** 2026-10-03

## A1: minimal `Landing` (brand, `nav-start`, `cta-start`) with scoped `.landing .btn-primary` styles
**Why:** The spec allows a minimal landing until A4; `.btn-primary` becomes global in A2, so the landing's button styles stay scoped to `.landing` until then. `App.css` still loads on the landing because `Root` imports `App` statically.
**Date:** 2026-10-03
