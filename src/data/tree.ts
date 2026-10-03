import evalsJson from './italian.evals.json'
import notesJson from './italian.notes.json'
import treeJson from './italian.tree.json'
import type { EvalTable, NoteTable, OpeningTree } from '../tree/types'

export const TREE = treeJson as OpeningTree
export const EVALS = evalsJson as EvalTable
export const NOTES = notesJson as NoteTable
