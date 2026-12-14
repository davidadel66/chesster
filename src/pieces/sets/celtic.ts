import { imagePieces } from '../imagePieces'

/** Maurizio Monge's celtic set (MIT; `src/assets/pieces/celtic/LICENSE`), its own chunk. */
export default imagePieces(import.meta.glob<string>('../../assets/pieces/celtic/*.svg', { query: '?url', import: 'default', eager: true }))
