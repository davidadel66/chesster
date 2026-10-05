// Types queens-gambit-black.evals.json as EvalTable (via allowArbitraryExtensions), so `evalsJson as EvalTable` typechecks
// and tsc doesn't infer a huge literal type from the generated data.
import type { EvalTable } from '../tree/types'

declare const evals: EvalTable
export default evals
