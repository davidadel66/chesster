// Types queens-gambit-black.notes.json as NoteTable (via allowArbitraryExtensions), so `notesJson as NoteTable` typechecks
// and tsc doesn't infer a huge literal type from the authored data.
import type { NoteTable } from '../tree/types'

declare const notes: NoteTable
export default notes
