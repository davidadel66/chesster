import { handleTutorStatus } from '../_lib/tutor'
import type { TutorDeps } from '../_lib/tutor'

/** GET /api/tutor/status: reports whether the voice coach is configured and its default models. */
export function handle(req: Request, deps?: TutorDeps): Promise<Response> {
  return handleTutorStatus(req, deps)
}

export const GET = (req: Request) => handle(req)
