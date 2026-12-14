import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { defaultPieces } from 'react-chessboard'
import type { PieceRenderObject } from 'react-chessboard'
import '@fontsource-variable/inter/wght.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
// Every page's styles, in the entry. React Flow's stylesheet now loads after them, with the study app's lazy chunk
// (ui-ux 20): App.css themes it through the `--xy-*` variables it reads (it defines only the `-default` ones) and
// otherwise outranks it, so the later load changes nothing.
import './App.css'
import { trackFocusOrigin } from './focusOrigin'
import { loadPieceSet } from './pieces/pieceSets'
import { applyPrefs } from './prefs/apply'
import type { Prefs } from './prefs/prefs'
import { loadPrefs } from './prefs/storage'
import { Root } from './Root'
import { registerServiceWorker } from './pwa/register'

// The device's settings take effect before the first render, so no board paints in the wrong colours.
const prefs = loadPrefs()
applyPrefs(prefs)
// The shortcuts' key filter tells a click's focus from the keyboard's (ui-ux 4.4).
trackFocusOrigin(document)

// The chosen piece set is in before the first render too, so no board paints in the default set first (cburnett
// is at once). One that can't be fetched (offline before it was ever used) is cburnett for this visit.
void loadPieceSet(prefs.pieces).then(
  (pieces) => render(prefs, pieces),
  () => render({ ...prefs, pieces: 'cburnett' }, defaultPieces),
)

function render(initialPrefs: Prefs, initialPieces: PieceRenderObject) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Root initialPrefs={initialPrefs} initialPieces={initialPieces} />
    </StrictMode>,
  )
}

// Installable, with offline Practice (ui-ux 21): the worker exists only in a production build.
if (import.meta.env.PROD) registerServiceWorker()
