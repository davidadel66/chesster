import { isAvailable, openingById } from './openings'
import type { Route } from './route'

// The tab's title (ui-ux ticket 03): the page, then the app. Root sets the routes' titles; the study app sets its
// own, because Explore, Practice and a bot game are its state, not routes. Root's title for the study route stands
// until the study app is in, so its loading shell and a failed load never keep the page before's title.

const APP = 'chesster'

/** What the study app is showing: a view of the opening, or a bot game from it. */
export type StudyView = 'explore' | 'practice' | 'game'

const VIEW: Record<StudyView, string> = { explore: 'Explore', practice: 'Practice', game: 'Bot game' }

/** A route's tab title; for the study app, the view the route opens (the study app then titles itself). */
export function pageTitle(route: Route): string {
  switch (route.name) {
    case 'landing':
      return APP
    case 'openings':
      return `Openings · ${APP}`
    case 'progress':
      return `Progress · ${APP}`
    case 'games':
      return `My Games · ${APP}`
    case 'profile':
      return `Profile · ${APP}`
    case 'credits':
      return `Credits · ${APP}`
    case 'start':
      return `Start · ${APP}`
    case 'learn': {
      const opening = isAvailable(route.openingId) ? openingById(route.openingId) : undefined
      return opening === undefined ? `Not found · ${APP}` : studyTitle(opening.name, route.mode === 'practice' ? 'practice' : 'explore')
    }
  }
}

/** The study app's tab title: "Italian Game · Practice · chesster". */
export function studyTitle(opening: string, view: StudyView): string {
  return `${opening} · ${VIEW[view]} · ${APP}`
}
