import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { MasterGame, OpeningTree } from '../tree/types'
import { GUESS_MOVES, gameResult, gameTitle, guessMove, guessResult, guessCount, guessTurn, lastTreeNode, playOpponent, skipGuess, startGuess, taughtKeys } from './guess'

/** Carlsen – Nakamura, Chessable Masters 2025 (Lichess masters id SirnWkMC): an Italian White won in 41 moves. */
const CARLSEN_NAKAMURA: MasterGame = {
  id: 'SirnWkMC',
  white: 'Carlsen, M.',
  black: 'Nakamura, Hi',
  whiteElo: 2833,
  blackElo: 2802,
  year: 2025,
  event: 'Chessable Masters Winners',
  result: '1-0',
  sans: (
    'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 O-O Bc5 c3 d6 Nbd2 O-O h3 Bb6 Re1 a5 a4 Be6 b3 Re8 Bb5 Bd7 Nc4 Bc5 Bd2 Ba7 ' +
    'Bxc6 Bxc6 Nxa5 Bxf2+ Kxf2 Rxa5 b4 Ra8 b5 Bd7 c4 c6 Kg1 Be6 a5 Nd7 Kh1 cxb5 cxb5 Nc5 Ra3 Bd7 Qb1 Ne6 a6 bxa6 ' +
    'bxa6 Nc5 a7 Qc7 Qa1 Bb5 Be3 Nxd3 Rb1 Bc4 Nd2 d5 exd5 f5 Qc3 e4 Qxc4 Qg3 Nf1 Nf2+ Bxf2 Qxa3 d6+ Kh7 Qd5 f4 Qf5+'
  ).split(' '),
}
/** The Italian's trunk: 1.e4 e5 2.Nf3 Nc6 3.Bc4. */
const TRUNK = 5

describe('startGuess: a master game to guess your side’s moves in', () => {
  it('opens at the trunk’s end, with the opponent to move first', () => {
    const state = startGuess(CARLSEN_NAKAMURA, 'white', TRUNK)
    expect(state.ply).toBe(TRUNK)
    expect(guessTurn(state)).toBe('opponent')
    const after = playOpponent(state)
    expect(after.ply).toBe(TRUNK + 1)
    expect(guessTurn(after)).toBe('you')
  })
})

describe('guessMove: your guess at your move', () => {
  // After 3…Nf6 White is to move: the master played 4.d3.
  const atYourMove = () => playOpponent(startGuess(CARLSEN_NAKAMURA, 'white', TRUNK))

  it('a correct guess plays it, marks it guessed and the opponent replies, then it is your next move', () => {
    const { state, outcome } = guessMove(atYourMove(), 'd2d3')
    expect(outcome).toBe('correct')
    expect(state.ply).toBe(TRUNK + 2)
    expect(state.marks).toEqual({ [TRUNK + 1]: 'guessed' })
    expect(guessTurn(state)).toBe('opponent')
    expect(guessTurn(playOpponent(state))).toBe('you') // 5.O-O to guess
  })

  it('a wrong legal guess reveals the master’s move without playing it; Skip then plays it, marked missed', () => {
    const { state, outcome } = guessMove(atYourMove(), 'b1c3')
    expect(outcome).toBe('wrong')
    expect(state.ply).toBe(TRUNK + 1)
    expect(state.reveal).toEqual({ tried: 'b1c3', master: 'd2d3' })
    expect(guessMove(state, 'd2d3').outcome, 'one guess a move').toBe('illegal')
    const played = skipGuess(state)
    expect(played.ply).toBe(TRUNK + 2)
    expect(played.reveal).toBeNull()
    expect(played.marks).toEqual({ [TRUNK + 1]: 'missed' })
  })

  it('an illegal move changes nothing', () => {
    const state = atYourMove()
    expect(guessMove(state, 'e1e3')).toEqual({ state, outcome: 'illegal' })
  })

  it('castling is guessed in standard UCI (e1g1)', () => {
    const at = guessMove(atYourMove(), 'd2d3').state // 4.d3 h6: 5.O-O to guess
    expect(guessMove(playOpponent(at), 'e1g1').outcome).toBe('correct')
  })
})

describe('the move Lines teaches is a good guess (decisions #17)', () => {
  const italian = JSON.parse(readFileSync(new URL('../data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree
  // After 3…Nf6 the tree teaches 4.Ng5; Carlsen played 4.d3.
  const atYourMove = () => playOpponent(startGuess(CARLSEN_NAKAMURA, 'white', TRUNK, taughtKeys(italian)))

  it('the taught move is also good: the master’s move is shown, then played; it counts as guessed', () => {
    const { state, outcome } = guessMove(atYourMove(), 'f3g5')
    expect(outcome).toBe('also-good')
    expect(state.ply, 'not played: the game plays the master’s').toBe(TRUNK + 1)
    expect(state.reveal).toEqual({ tried: 'f3g5', master: 'd2d3' })
    const played = skipGuess(state)
    expect(played.ply).toBe(TRUNK + 2)
    expect(played.marks).toEqual({ [TRUNK + 1]: 'also-good' })
    expect(guessCount(played)).toEqual({ guessed: 1, total: 1 })
  })

  it('a move the tree doesn’t teach there is still wrong, and without the tree the taught move is too', () => {
    expect(guessMove(atYourMove(), 'b1c3').outcome).toBe('wrong')
    expect(guessMove(playOpponent(startGuess(CARLSEN_NAKAMURA, 'white', TRUNK)), 'f3g5').outcome).toBe('wrong')
  })

  it('once the game has left the tree, no move is taught', () => {
    // 4.d3 h6 5.O-O: the position after 4…h6 is in no line of the tree, so 5.Ng5 there is only wrong.
    const at = playOpponent(guessMove(atYourMove(), 'd2d3').state)
    expect(guessMove(at, 'f3g5').outcome).toBe('wrong')
  })
})

describe('skipGuess: Skip plays the master’s move', () => {
  it('plays it at your move, marked skipped (not guessed)', () => {
    const state = skipGuess(playOpponent(startGuess(CARLSEN_NAKAMURA, 'white', TRUNK)))
    expect(state.ply).toBe(TRUNK + 2)
    expect(state.marks).toEqual({ [TRUNK + 1]: 'skipped' })
  })

  it('does nothing when it is not your move', () => {
    const state = startGuess(CARLSEN_NAKAMURA, 'white', TRUNK)
    expect(skipGuess(state)).toBe(state)
  })
})

/** Plays the game to its end: at your moves, `answer(ply)` says whether to guess right, wrong or skip. */
function playThrough(side: 'white' | 'black', answer: (ply: number) => 'right' | 'wrong' | 'skip') {
  let state = startGuess(CARLSEN_NAKAMURA, side, TRUNK)
  for (let i = 0; i < 200 && guessTurn(state) !== 'done'; i++) {
    if (guessTurn(state) === 'opponent') state = playOpponent(state)
    else if (answer(state.ply) === 'skip') state = skipGuess(state)
    else if (answer(state.ply) === 'right') state = guessMove(state, state.ucis[state.ply]).state
    else {
      // a legal move other than the master's: the king's knight's pawn, one square or two
      const wrong = ['g2g3', 'g2g4', 'h2h3', 'a2a3', 'g7g6', 'g7g5', 'a7a6', 'h7h6'].find((u) => guessMove(state, u).outcome === 'wrong')!
      state = skipGuess(guessMove(state, wrong).state)
    }
  }
  return state
}

describe('the end and the score', () => {
  it('a game runs to move GUESS_MOVES (30): Black’s 30th move is its last', () => {
    expect(GUESS_MOVES).toBe(30)
    const state = playThrough('white', () => 'right')
    expect(guessTurn(state)).toBe('done')
    expect(state.ply).toBe(60)
    expect(state.sans[59]).toBe('Bb5') // 30…Bb5
  })

  it('a game shorter than that runs to its end', () => {
    const short = startGuess({ sans: CARLSEN_NAKAMURA.sans.slice(0, 20) }, 'white', TRUNK)
    expect(short.end).toBe(20)
  })

  it('counts your moves guessed of your moves decided: a miss and a skip are not guessed', () => {
    const fresh = startGuess(CARLSEN_NAKAMURA, 'white', TRUNK)
    expect(guessCount(fresh)).toEqual({ guessed: 0, total: 0 })
    // White's moves after the trunk: plies 6, 8, …, 58 (4.d3 to 30.Qa1): 27 of them.
    const state = playThrough('white', (ply) => (ply === 6 ? 'wrong' : ply === 8 ? 'skip' : 'right'))
    expect(guessCount(state)).toEqual({ guessed: 25, total: 27 })
    expect(state.marks[6]).toBe('missed')
    expect(state.marks[8]).toBe('skipped')
  })

  it('as Black, your moves are Black’s', () => {
    const state = playThrough('black', () => 'right')
    // Black's moves from 3…Nf6 (ply 5) to 30…Bb5 (ply 59): 28 of them.
    expect(guessCount(state)).toEqual({ guessed: 28, total: 28 })
  })
})

describe('guessResult: the end in the foot, in a line result’s tones (ADR 0015)', () => {
  it('reads "n of m guessed": all → success, some → neutral, none → danger', () => {
    expect(guessResult({ guessed: 27, total: 27 })).toEqual({ text: '27 of 27 guessed', tone: 'success' })
    expect(guessResult({ guessed: 12, total: 27 })).toEqual({ text: '12 of 27 guessed', tone: 'neutral' })
    expect(guessResult({ guessed: 0, total: 27 })).toEqual({ text: '0 of 27 guessed', tone: 'danger' })
  })
})

describe('gameTitle: the players by surname, as the header and the list name a game', () => {
  it('takes the name before the comma', () => {
    expect(gameTitle(CARLSEN_NAKAMURA)).toBe('Carlsen – Nakamura')
    expect(gameTitle({ white: 'So, W..', black: 'Caruana, Fabiano' })).toBe('So – Caruana')
  })

  it('keeps a name without a comma whole', () => {
    expect(gameTitle({ white: 'Kasparov', black: 'Deep Blue' })).toBe('Kasparov – Deep Blue')
  })
})

describe('gameResult: a game’s result as the list writes it', () => {
  it('uses an en dash, and halves for a draw', () => {
    expect(gameResult('1-0')).toBe('1–0')
    expect(gameResult('0-1')).toBe('0–1')
    expect(gameResult('1/2-1/2')).toBe('½–½')
  })
})

describe('lastTreeNode: the deepest position of the opening’s tree the game reached (Review opens it)', () => {
  const italian = JSON.parse(readFileSync(new URL('../data/italian.tree.json', import.meta.url), 'utf8')) as OpeningTree
  const ucisOf = (sans: string[]) => startGuess({ sans }, 'white').ucis

  // The Italian's tree teaches 3…Bc5 4.c3 Nf6 5.d4 exd4 6.cxd4.
  const GIUOCO = 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4'.split(' ')

  it('follows the tree while the game plays the opponent’s move and yours', () => {
    // 6…Bb6 is in the tree, but 7.d5 is not its 7.e5
    expect(lastTreeNode(italian, ucisOf([...GIUOCO, 'Bb6', 'd5']))).toBe('f8c5.c2c3.g8f6.d2d4.e5d4.c3d4')
  })

  it('stops at the last node whose move of yours the game played too', () => {
    // 4…Nf6 5.d3, not the tree's 5.d4: the node of 3…Bc5 4.c3 is the last reached
    expect(lastTreeNode(italian, ucisOf('e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3'.split(' ')))).toBe('f8c5.c2c3')
  })

  it('is the root when the game leaves the tree at once, and null off the trunk', () => {
    expect(lastTreeNode(italian, ucisOf(CARLSEN_NAKAMURA.sans)), '4.d3 is not the tree’s 4.Ng5').toBe('root')
    expect(lastTreeNode(italian, ucisOf('d4 d5'.split(' ')))).toBeNull()
  })
})
