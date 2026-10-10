import type { OpeningId } from '../../src/openings'
import type { OpeningTree } from '../../src/tree/types'
import caroKann from '../../src/data/caro-kann.tree.json'
import dutch from '../../src/data/dutch.tree.json'
import french from '../../src/data/french.tree.json'
import italian from '../../src/data/italian.tree.json'
import kingsPawn from '../../src/data/kings-pawn.tree.json'
import london from '../../src/data/london.tree.json'
import queensGambit from '../../src/data/queens-gambit.tree.json'
import queensPawn from '../../src/data/queens-pawn.tree.json'
import ruyLopez from '../../src/data/ruy-lopez.tree.json'
import scandinavian from '../../src/data/scandinavian.tree.json'
import scotch from '../../src/data/scotch.tree.json'
import sicilian from '../../src/data/sicilian.tree.json'

/** The trees for the server's matcher: static imports, so the function bundle carries them. */
const TREES: Record<OpeningId, OpeningTree> = {
  italian: italian as OpeningTree,
  'ruy-lopez': ruyLopez as OpeningTree,
  scotch: scotch as OpeningTree,
  london: london as OpeningTree,
  'queens-gambit': queensGambit as OpeningTree,
  'kings-pawn': kingsPawn as OpeningTree,
  sicilian: sicilian as OpeningTree,
  french: french as OpeningTree,
  'caro-kann': caroKann as OpeningTree,
  scandinavian: scandinavian as OpeningTree,
  'queens-pawn': queensPawn as OpeningTree,
  dutch: dutch as OpeningTree,
}

export const loadTree = (id: OpeningId): Promise<OpeningTree> => Promise.resolve(TREES[id])
