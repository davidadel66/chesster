// Types queens-gambit.masters.json as MastersFile (via allowArbitraryExtensions), so tsc doesn't infer a literal type
// from the generated data.
import type { MastersFile } from '../tree/types'

declare const masters: MastersFile
export default masters
