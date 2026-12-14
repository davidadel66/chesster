import { imagePieces } from '../imagePieces'

/** Alexis Luengas's chessnut set (Apache 2.0; `src/assets/pieces/chessnut/LICENSE`), its own chunk. */
export default imagePieces(import.meta.glob<string>('../../assets/pieces/chessnut/*.svg', { query: '?url', import: 'default', eager: true }))
