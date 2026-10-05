// Types queens-gambit-black.tree.json as OpeningTree (via allowArbitraryExtensions), so `treeJson as OpeningTree` typechecks
// and tsc doesn't infer a huge literal type from the generated data.
import type { OpeningTree } from '../tree/types'

declare const tree: OpeningTree
export default tree
