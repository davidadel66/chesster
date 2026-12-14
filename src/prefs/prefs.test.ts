import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, parsePrefs } from './prefs'

describe('parsePrefs', () => {
  it('reads nothing stored as sound on and the wood board', () => {
    expect(parsePrefs(null)).toEqual({ sound: 'on', board: 'wood' })
    expect(DEFAULT_PREFS).toEqual({ sound: 'on', board: 'wood' })
  })

  it("reads sound 'off' as muted, the board missing as wood", () => {
    expect(parsePrefs('{"sound":"off"}')).toEqual({ sound: 'off', board: 'wood' })
  })

  it('reads a board alone with the sound on', () => {
    expect(parsePrefs('{"board":"blue"}')).toEqual({ sound: 'on', board: 'blue' })
    expect(parsePrefs('{"sound":"on","board":"green"}')).toEqual({ sound: 'on', board: 'green' })
    expect(parsePrefs('{"sound":"off","board":"grey"}')).toEqual({ sound: 'off', board: 'grey' })
  })

  it('reads junk as the defaults', () => {
    for (const raw of ['', 'not json', '{', '[]', '"off"', '42', 'null', 'true'])
      expect(parsePrefs(raw), raw).toEqual({ sound: 'on', board: 'wood' })
  })

  it('reads an unknown value as that field’s default and keeps the other field', () => {
    expect(parsePrefs('{"sound":"loud","board":"green"}')).toEqual({ sound: 'on', board: 'green' })
    expect(parsePrefs('{"sound":"off","board":"purple"}')).toEqual({ sound: 'off', board: 'wood' })
    expect(parsePrefs('{"sound":false,"board":2}')).toEqual({ sound: 'on', board: 'wood' })
    expect(parsePrefs('{"sound":"OFF","board":"Green"}')).toEqual({ sound: 'on', board: 'wood' })
  })

  it('ignores fields it does not know', () => {
    expect(parsePrefs('{"sound":"off","volume":3,"pieces":"cburnett"}')).toEqual({ sound: 'off', board: 'wood' })
  })
})
