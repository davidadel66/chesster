import { defaultDeps } from '../_lib/deps'
import type { Deps } from '../_lib/deps'
import { HttpError, guarded, json } from '../_lib/http'
import { syncStale } from '../_lib/sync'
import { loadTree } from '../_lib/trees'

/** The daily backstop (Vercel's cron, ADR 0004): every connection not synced in the last 55 minutes. Visits sync the rest. */
export async function handle(req: Request, deps: Deps, secret = process.env.CRON_SECRET): Promise<Response> {
  return guarded(async () => {
    const header = req.headers.get('authorization') ?? ''
    if (!secret || header !== `Bearer ${secret}`) throw new HttpError(401, 'bad cron secret')
    const result = await syncStale(deps, loadTree)
    return json(200, result)
  })
}

export const POST = (req: Request) => handle(req, defaultDeps())
export const GET = POST
