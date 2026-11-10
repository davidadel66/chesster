import { describe, expect, it } from 'vitest'
import { finishedEval } from './finished'

describe('finishedEval', () => {
  it('scores a checkmate by who won, never as mate 0', () => {
    // Fool's mate: White is mated.
    expect(finishedEval('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toEqual({ result: '0-1' })
    // Scholar's mate: Black is mated.
    expect(finishedEval('r1bqkb1r/pppp1Qpp/2n2n2/4p3/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 0 4')).toEqual({ result: '1-0' })
  })

  it('scores a stalemate and bare kings as a draw', () => {
    expect(finishedEval('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toEqual({ result: '1/2-1/2' })
    expect(finishedEval('8/8/4k3/8/8/4K3/8/8 w - - 0 1')).toEqual({ result: '1/2-1/2' })
  })

  it('leaves a position with moves to play to the engine', () => {
    expect(finishedEval('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1')).toBeNull()
  })

  it('leaves a position at the fifty-move clock to the engine: the draw is a claim, the game may go on', () => {
    expect(finishedEval('4k3/8/8/8/8/8/4R3/4K3 w - - 100 120')).toBeNull()
  })
})
