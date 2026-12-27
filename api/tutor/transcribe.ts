import { handleTutorTranscribe } from '../_lib/tutor'
import type { TutorDeps } from '../_lib/tutor'

/** POST /api/tutor/transcribe: transcribes base64 audio bytes via OpenRouter STT. */
export function handle(req: Request, deps?: TutorDeps): Promise<Response> {
  return handleTutorTranscribe(req, deps)
}

export const POST = (req: Request) => handle(req)
