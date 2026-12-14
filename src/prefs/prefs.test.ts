import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, parsePrefs } from './prefs'

describe('parsePrefs', () => {
  it('reads nothing stored as sound on, the wood board and the cburnett pieces', () => {
    expect(parsePrefs(null)).toEqual({ sound: 'on', board: 'wood', pieces: 'cburnett' })
    expect(DEFAULT_PREFS).toEqual({ sound: 'on', board: 'wood', pieces: 'cburnett' })
  })

  it("reads sound 'off' as muted, the board missing as wood", () => {
    expect(parsePrefs('{"sound":"off"}')).toEqual({ sound: 'off', board: 'wood', pieces: 'cburnett' })
  })

  it('reads a board alone with the sound on', () => {
    expect(parsePrefs('{"board":"blue"}')).toEqual({ sound: 'on', board: 'blue', pieces: 'cburnett' })
    expect(parsePrefs('{"sound":"on","board":"green"}')).toEqual({ sound: 'on', board: 'green', pieces: 'cburnett' })
    expect(parsePrefs('{"sound":"off","board":"grey"}')).toEqual({ sound: 'off', board: 'grey', pieces: 'cburnett' })
  })

  it('reads a piece set beside the other settings', () => {
    expect(parsePrefs('{"pieces":"chessnut"}')).toEqual({ sound: 'on', board: 'wood', pieces: 'chessnut' })
    expect(parsePrefs('{"sound":"off","board":"blue","pieces":"celtic"}')).toEqual({ sound: 'off', board: 'blue', pieces: 'celtic' })
    expect(parsePrefs('{"pieces":"cburnett"}')).toEqual({ sound: 'on', board: 'wood', pieces: 'cburnett' })
  })

  it('reads junk as the defaults', () => {
    for (const raw of ['', 'not json', '{', '[]', '"off"', '42', 'null', 'true'])
      expect(parsePrefs(raw), raw).toEqual({ sound: 'on', board: 'wood', pieces: 'cburnett' })
  })

  it('reads an unknown value as that field’s default and keeps the other fields', () => {
    expect(parsePrefs('{"sound":"loud","board":"green"}')).toEqual({ sound: 'on', board: 'green', pieces: 'cburnett' })
    expect(parsePrefs('{"sound":"off","board":"purple"}')).toEqual({ sound: 'off', board: 'wood', pieces: 'cburnett' })
    expect(parsePrefs('{"sound":false,"board":2}')).toEqual({ sound: 'on', board: 'wood', pieces: 'cburnett' })
    expect(parsePrefs('{"sound":"OFF","board":"Green"}')).toEqual({ sound: 'on', board: 'wood', pieces: 'cburnett' })
    // A set this app doesn't have (lila's other sets, a later app's, a wrong case or type) is the default set.
    for (const pieces of ['"merida"', '"Chessnut"', '"fantasy"', '""', '3', 'null', '{}'])
      expect(parsePrefs(`{"sound":"off","board":"green","pieces":${pieces}}`), pieces).toEqual({ sound: 'off', board: 'green', pieces: 'cburnett' })
  })

  it('reads a record ticket 14 saved (sound and board, no pieces) as before, with the default set', () => {
    for (const [raw, sound, board] of [
      ['{"sound":"on","board":"wood"}', 'on', 'wood'],
      ['{"sound":"off","board":"grey"}', 'off', 'grey'],
      ['{"sound":"on","board":"green"}', 'on', 'green'],
    ] as const)
      expect(parsePrefs(raw), raw).toEqual({ sound, board, pieces: 'cburnett' })
  })

  it('ignores fields it does not know', () => {
    expect(parsePrefs('{"sound":"off","volume":3,"theme":"dark"}')).toEqual({ sound: 'off', board: 'wood', pieces: 'cburnett' })
  })
})
