import { chesscomUsernameOf, saveConnection } from '../_lib/connect'
import { defaultDeps, userOf } from '../_lib/deps'
import type { Deps } from '../_lib/deps'
import { HttpError, bearer, guarded, json } from '../_lib/http'

/** POST { username }: checks the Chess.com profile exists and connects it (public data: not verified as yours). */
export async function handle(req: Request, deps: Deps): Promise<Response> {
  return guarded(async () => {
    const user = await userOf(deps, bearer(req))
    const body = (await req.json().catch(() => ({}))) as { username?: unknown }
    if (typeof body.username !== 'string' || body.username.trim() === '') throw new HttpError(400, 'username is required')
    const username = await chesscomUsernameOf(deps, body.username)
    const connection = await saveConnection(deps, user.id, 'chesscom', username, false)
    return json(200, { connection })
  })
}

export const POST = (req: Request) => handle(req, defaultDeps())
