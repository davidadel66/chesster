import { isPlatform, removeConnection } from '../_lib/connect'
import { defaultDeps, userOf } from '../_lib/deps'
import type { Deps } from '../_lib/deps'
import { HttpError, bearer, guarded, json } from '../_lib/http'

/** DELETE /api/connect/<platform>: disconnects the site and forgets its games. */
export async function handle(req: Request, deps: Deps): Promise<Response> {
  return guarded(async () => {
    const user = await userOf(deps, bearer(req))
    const platform = new URL(req.url).pathname.split('/').pop()
    if (!isPlatform(platform)) throw new HttpError(404, 'unknown platform')
    await removeConnection(deps, user.id, platform)
    return json(200, { ok: true })
  })
}

export const DELETE = (req: Request) => handle(req, defaultDeps())
