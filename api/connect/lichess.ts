import { lichessUsernameOf, saveConnection } from '../_lib/connect'
import { defaultDeps, userOf } from '../_lib/deps'
import type { Deps } from '../_lib/deps'
import { HttpError, bearer, guarded, json } from '../_lib/http'

/** POST { accessToken } (the Lichess token the browser obtained by PKCE): verifies whose it is and connects it. */
export async function handle(req: Request, deps: Deps): Promise<Response> {
  return guarded(async () => {
    const user = await userOf(deps, bearer(req))
    const body = (await req.json().catch(() => ({}))) as { accessToken?: unknown }
    if (typeof body.accessToken !== 'string' || body.accessToken === '') throw new HttpError(400, 'accessToken is required')
    const username = await lichessUsernameOf(deps, body.accessToken)
    const connection = await saveConnection(deps, user.id, 'lichess', username, true)
    return json(200, { connection })
  })
}

export const POST = (req: Request) => handle(req, defaultDeps())
