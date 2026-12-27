import { handleTutorChat } from '../_lib/tutor'
import type { TutorDeps } from '../_lib/tutor'

/** POST /api/tutor/chat: streams SSE chat completions (text + tool calls) via OpenRouter. */
export function handle(req: Request, deps?: TutorDeps): Promise<Response> {
  return handleTutorChat(req, deps)
}

export const POST = (req: Request) => handle(req)
