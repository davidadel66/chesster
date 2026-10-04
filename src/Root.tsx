import App from './App'
import { Landing } from './components/Landing'
import { useRoute } from './route'

/** Hash routing: `#/italian` is the study app, everything else the landing page. */
export function Root() {
  return useRoute() === 'italian' ? <App /> : <Landing />
}
