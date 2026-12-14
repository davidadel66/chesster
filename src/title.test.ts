import { describe, expect, it } from 'vitest'
import { pageTitle, studyTitle } from './title'

// ui-ux ticket 03 (plan 1.10): every tab has a title. Root titles the routes; the study app titles itself, since
// Explore, Practice and a bot game are its own state, not routes (Root's title for it stands while it loads).

describe('pageTitle', () => {
  it('names the page, then the app', () => {
    expect(pageTitle({ name: 'landing' })).toBe('chesster')
    expect(pageTitle({ name: 'openings', side: 'white' })).toBe('Openings · chesster')
    expect(pageTitle({ name: 'openings', side: 'black' })).toBe('Openings · chesster')
    expect(pageTitle({ name: 'progress' })).toBe('Progress · chesster')
    expect(pageTitle({ name: 'games', query: 'range=1y&side=black' })).toBe('My Games · chesster')
    expect(pageTitle({ name: 'profile' })).toBe('Profile · chesster')
    expect(pageTitle({ name: 'credits' })).toBe('Credits · chesster')
  })

  it('calls both steps of the first run "Start" (ui-ux 18)', () => {
    expect(pageTitle({ name: 'start' })).toBe('Start · chesster')
    expect(pageTitle({ name: 'start', side: 'black' })).toBe('Start · chesster')
  })

  it('titles an opening the app has as the study app will (Explore, or Practice by the route), so its loading and a failed load have a title too; any other is "Not found"', () => {
    expect(pageTitle({ name: 'learn', openingId: 'italian', mode: 'practice' })).toBe('Italian Game · Practice · chesster')
    expect(pageTitle({ name: 'learn', openingId: 'sicilian', node: 'x' })).toBe('Sicilian Defense · Explore · chesster')
    expect(pageTitle({ name: 'learn', openingId: 'nope' })).toBe('Not found · chesster')
  })
})

describe('studyTitle', () => {
  it('names the opening, then what you are doing in it, then the app', () => {
    expect(studyTitle('Italian Game', 'explore')).toBe('Italian Game · Explore · chesster')
    expect(studyTitle('Italian Game', 'practice')).toBe('Italian Game · Practice · chesster')
    expect(studyTitle('Sicilian Defense', 'game')).toBe('Sicilian Defense · Bot game · chesster')
  })
})
