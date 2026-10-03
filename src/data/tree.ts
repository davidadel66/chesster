import evalsJson from './italian.evals.json'
import treeJson from './italian.tree.json'
import type { EvalTable, OpeningTree } from '../tree/types'

export const TREE = treeJson as OpeningTree
export const EVALS = evalsJson as EvalTable
