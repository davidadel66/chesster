import { defaultDeps, userOf } from './_lib/deps'
import type { Deps } from './_lib/deps'
import { bearer, guarded, json } from './_lib/http'
import { syncUser } from './_lib/sync'
import { loadTree } from './_lib/trees'

/** POST /api/sync: pulls new games for the signed-in user's connections (a site synced within 10 seconds is left alone; `skipped` when that is all of them). */
export async function handle(req: Request, deps: Deps): Promise<Response> {
  return guarded(async () => {
    const user = await userOf(deps, bearer(req))
    const result = await syncUser(deps, user.id, loadTree)
    return json(200, result)
  })
}

export const POST = (req: Request) => handle(req, defaultDeps())
