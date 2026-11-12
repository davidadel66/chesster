import { describe, expect, it } from 'vitest'
import { BANDS, DEFAULT_BAND } from '../openings'
import { bandForRating } from './level'

describe('bandForRating', () => {
  it('maps a Lichess-scale rating to the level whose range holds it', () => {
    expect(bandForRating(0)).toBe('u1400')
    expect(bandForRating(1399)).toBe('u1400')
    expect(bandForRating(1400)).toBe('1400-1800')
    expect(bandForRating(1799)).toBe('1400-1800')
    expect(bandForRating(1800)).toBe('1800plus')
    expect(bandForRating(2900)).toBe('1800plus')
  })

  it('gives the default level without a rating', () => {
    expect(bandForRating(null)).toBe(DEFAULT_BAND)
  })

  it('reads the ranges from BANDS: each level starts at its min, the lowest at 0', () => {
    expect(BANDS.map((b) => b.min)).toEqual([0, 1400, 1800])
    expect(BANDS[0].min).toBe(0)
    for (let i = 1; i < BANDS.length; i++) expect(BANDS[i].min, 'lowest first').toBeGreaterThan(BANDS[i - 1].min)
    for (const b of BANDS) expect(bandForRating(b.min)).toBe(b.id)
  })
})
