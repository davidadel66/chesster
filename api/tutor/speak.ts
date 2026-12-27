import { handleTutorSpeak } from '../_lib/tutor'
import type { TutorDeps } from '../_lib/tutor'

/** POST /api/tutor/speak: synthesizes MP3 speech audio via OpenRouter TTS. */
export function handle(req: Request, deps?: TutorDeps): Promise<Response> {
  return handleTutorSpeak(req, deps)
}

export const POST = (req: Request) => handle(req)
