import { AVAILABLE } from './openings'
import type { Route } from './route'

// The tab's title (ui-ux ticket 03): the page, then the app. Root sets the routes' titles; the study app sets its
// own, because Explore, Practice and a bot game are its state, not routes.

const APP = 'chesster'

/** What the study app is showing: a view of the opening, or a bot game from it. */
export type StudyView = 'explore' | 'practice' | 'game'

const VIEW: Record<StudyView, string> = { explore: 'Explore', practice: 'Practice', game: 'Bot game' }

/** A route's tab title; null for the study app on an opening the app has (the study app titles itself). */
export function pageTitle(route: Route): string | null {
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
    case 'learn':
      return (AVAILABLE as string[]).includes(route.openingId) ? null : `Not found · ${APP}`
  }
}

/** The study app's tab title: "Italian Game · Practice · chesster". */
export function studyTitle(opening: string, view: StudyView): string {
  return `${opening} · ${VIEW[view]} · ${APP}`
}
