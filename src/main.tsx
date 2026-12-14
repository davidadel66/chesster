import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter/wght.css'
import '@fontsource/instrument-serif/400.css'
import '@fontsource/instrument-serif/400-italic.css'
// Every page's styles, in the entry. React Flow's stylesheet now loads after them, with the study app's lazy chunk
// (ui-ux 20): App.css themes it through the `--xy-*` variables it reads (it defines only the `-default` ones) and
// otherwise outranks it, so the later load changes nothing.
import './App.css'
import { Root } from './Root'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
