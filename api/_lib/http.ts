/** Small helpers for the Vercel functions (web-standard Request/Response handlers). */
export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

export class HttpError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** Runs a handler and turns thrown HttpErrors (and anything else) into JSON responses. */
export async function guarded(run: () => Promise<Response>): Promise<Response> {
  try {
    return await run()
  } catch (e) {
    if (e instanceof HttpError) return json(e.status, { error: e.message })
    return json(500, { error: e instanceof Error ? e.message : 'unexpected error' })
  }
}

/** The bearer token of a request, or a 401. */
export function bearer(req: Request): string {
  const header = req.headers.get('authorization') ?? ''
  const m = /^Bearer (.+)$/i.exec(header)
  if (!m) throw new HttpError(401, 'sign in first')
  return m[1]
}
