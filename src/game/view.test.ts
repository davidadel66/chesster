import { describe, expect, it } from 'vitest'
import { gameView, scoredText } from './view'
import type { GameMoment } from './view'

const playing: GameMoment = { status: 'playing', outcome: null, resigned: false, toMove: 'white', side: 'white', atBookEnd: false }

describe('gameView: what the bot game says (ui-ux 11)', () => {
  it('during play the turn is only announced: no result, no message; Resign and Leave game', () => {
    expect(gameView({ ...playing, atBookEnd: true })).toEqual({ live: 'The book ends here', result: null, message: null, canResign: true, exit: 'Leave game' })
    expect(gameView(playing).live).toBe('Your move')
    expect(gameView({ ...playing, toMove: 'black' }).live).toBe('Black thinks…')
    expect(gameView({ ...playing, side: 'black', toMove: 'white' }).live).toBe('White thinks…')
  })

  it('a finished game shows its result in its tone while it is scored, then offers Back', () => {
    const won = gameView({ ...playing, status: 'scoring', outcome: 'win' })
    expect(won).toEqual({ live: 'Scoring your moves…', result: { text: 'You won', tone: 'success' }, message: null, canResign: false, exit: 'Leave game' })
    expect(gameView({ ...playing, status: 'scored', outcome: 'draw' })).toEqual({
      live: 'A draw',
      result: { text: 'A draw', tone: 'neutral' },
      message: null,
      canResign: false,
      exit: 'Back',
    })
    expect(gameView({ ...playing, status: 'scored', outcome: 'loss' }).result).toEqual({ text: 'You lost', tone: 'danger' })
    expect(gameView({ ...playing, status: 'scored', outcome: 'loss', resigned: true }).result).toEqual({ text: 'You resigned', tone: 'danger' })
  })

  it('with no engine (none in this browser, or it did not load) or a stopped one, says so in one line and offers Back', () => {
    expect(gameView({ ...playing, status: 'unsupported' })).toEqual({
      live: 'No engine here',
      result: null,
      message: { text: 'No engine here: this browser can’t run it', tone: 'danger' },
      canResign: false,
      exit: 'Back',
    })
    expect(gameView({ ...playing, status: 'no-engine' }).message).toEqual({ text: 'No engine here: it didn’t load', tone: 'danger' })
    expect(gameView({ ...playing, status: 'error' })).toEqual({
      live: 'The engine stopped',
      result: null,
      message: { text: 'The engine stopped', tone: 'danger' },
      canResign: false,
      exit: 'Back',
    })
  })

  it('a game over before the engine fails keeps its result', () => {
    expect(gameView({ ...playing, status: 'error', outcome: 'win' }).result).toEqual({ text: 'You won', tone: 'success' })
  })
})

describe('scoredText', () => {
  it('names how many moves past the book were scored', () => {
    expect(scoredText(8)).toBe('Your first 8 moves past the book, scored by the engine.')
    expect(scoredText(1)).toBe('Your first move past the book, scored by the engine.')
    expect(scoredText(0)).toBe('No move of yours past the book to score.')
  })
})
