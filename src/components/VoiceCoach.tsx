import type { CSSProperties } from 'react'
import type { TutorContext } from '../tutor/context'
import { StepIcon } from './StepIcon'
import { buildQuickTriggers } from './useVoiceCoach'
import type { CoachPhase, VoiceCoachState } from './useVoiceCoach'

function isVoiceBusy(phase: CoachPhase): boolean {
  return phase === 'listening' || phase === 'transcribing' || phase === 'thinking' || phase === 'speaking'
}

function orbAriaLabel(phase: CoachPhase): string {
  switch (phase) {
    case 'listening':
      return 'Listening — tap to send question (V)'
    case 'transcribing':
      return 'Understanding speech — tap to cancel'
    case 'thinking':
      return 'Coach is thinking — tap to stop'
    case 'speaking':
      return 'Coach is speaking — tap to stop'
    default:
      return 'Ask Voice Coach (V)'
  }
}

function busyLabel(phase: CoachPhase): string {
  switch (phase) {
    case 'listening':
      return 'Listening…'
    case 'transcribing':
      return 'Understanding…'
    case 'thinking':
      return 'Thinking…'
    case 'speaking':
      return 'Speaking…'
    default:
      return ''
  }
}

function OrbGlyph({ phase }: { phase: CoachPhase }) {
  if (phase === 'speaking') {
    return (
      <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
        <rect x="3" y="3" width="8" height="8" rx="1.5" fill="currentColor" />
      </svg>
    )
  }
  if (phase === 'thinking' || phase === 'transcribing') {
    return (
      <svg className="coach-orb-dots" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="3.5" cy="8" r="1.5" fill="currentColor" />
        <circle cx="8" cy="8" r="1.5" fill="currentColor" />
        <circle cx="12.5" cy="8" r="1.5" fill="currentColor" />
      </svg>
    )
  }
  // Minimalist microphone icon (idle, listening, error).
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5.5" y="2" width="5" height="7.5" rx="2.5" />
      <path d="M3.2 8.2a4.8 4.8 0 0 0 9.6 0" />
      <path d="M8 13v2" />
    </svg>
  )
}

export interface VoiceCoachControlsProps {
  coach: VoiceCoachState
  context: TutorContext
  /** Layout variant for Practice vs Explore docking. */
  variant: 'practice' | 'explore'
}

/**
 * Tactile, voice-over-first coach controls: Acoustic Coach Orb (tap to talk / barge-in; V shortcut),
 * 1–2 subtle contextual one-tap voice triggers, and quiet Replay / Stop / CC controls.
 * Strictly zero text inputs or chat logs.
 */
export function VoiceCoachControls({ coach, context, variant }: VoiceCoachControlsProps) {
  const busy = isVoiceBusy(coach.phase)
  const triggers = buildQuickTriggers(context)
  const level = coach.phase === 'listening' ? coach.micLevel : coach.phase === 'speaking' ? coach.outputLevel : 0
  const orbStyle = { '--coach-level': level.toFixed(3) } as CSSProperties
  const label = orbAriaLabel(coach.phase)

  return (
    <div
      className={`coach-bar coach-bar--${variant}`}
      role="region"
      aria-label="Voice coach"
      data-testid="coach-bar"
      data-phase={coach.phase}
    >
      <button
        type="button"
        className="coach-orb"
        data-testid="coach-orb"
        data-phase={coach.phase}
        aria-pressed={busy}
        aria-label={label}
        title={label}
        style={orbStyle}
        onClick={coach.toggleVoice}
      >
        <OrbGlyph phase={coach.phase} />
      </button>

      {busy ? (
        <div className="coach-live-group">
          <span className="coach-phase-label" data-testid="coach-phase-label">
            {busyLabel(coach.phase)}
          </span>
          <button
            type="button"
            className="coach-tool coach-stop"
            data-testid="coach-stop"
            aria-label="Stop Voice Coach"
            title="Stop (Esc)"
            onClick={coach.stop}
          >
            Stop
          </button>
        </div>
      ) : (
        <div className="coach-triggers">
          {triggers.map((trigger, i) => (
            <button
              key={trigger.label}
              type="button"
              className="coach-trigger"
              data-testid="coach-trigger"
              data-secondary={i > 0 ? 'true' : undefined}
              onClick={() => coach.askPrompt(trigger.prompt)}
            >
              {trigger.label}
            </button>
          ))}
        </div>
      )}

      <div className="coach-tools">
        {!busy && coach.canReplay && (
          <button
            type="button"
            className="coach-tool coach-replay"
            data-testid="coach-replay"
            aria-label="Replay last explanation"
            title="Replay last explanation"
            onClick={coach.replay}
          >
            <StepIcon kind="replay" />
          </button>
        )}
        <button
          type="button"
          className="coach-tool coach-cc"
          data-testid="coach-cc"
          aria-pressed={coach.captionsOn}
          aria-label="CC subtitles"
          title={coach.captionsOn ? 'Subtitles on (CC)' : 'Subtitles off (CC)'}
          onClick={coach.toggleCaptions}
        >
          CC
        </button>
      </div>
    </div>
  )
}

export interface VoiceCoachStageProps {
  coach: VoiceCoachState
  mode: 'practice' | 'explore'
}

/**
 * Non-layout-shifting overlay stage mounted inside the board wrapper:
 * - Top: Coach demo playback bar (`Coach demo` + `[◀][▶]` + `Back to drill`) and ephemeral tool/setup whisper
 * - Bottom: Single-utterance cinema subtitle ribbon (`CC`), strictly synced to live audio playback
 */
export function VoiceCoachStage({ coach, mode }: VoiceCoachStageProps) {
  const { demo } = coach
  const showSubtitle = coach.captionsOn && coach.subtitle !== null
  const showNotice = coach.errorMessage !== null
  const showWhisper = !showNotice && coach.statusWhisper !== null

  return (
    <div className="coach-stage" data-testid="coach-stage">
      <div className="coach-stage-top">
        {demo !== null && (
          <div
            className="coach-demo-bar"
            role="region"
            aria-label="Coach demonstration"
            data-testid="coach-demo"
          >
            <span className="coach-demo-badge">Coach demo</span>
            {demo.caption && (
              <span className="coach-demo-caption" data-testid="coach-demo-caption">
                {demo.caption}
              </span>
            )}
            <span className="coach-demo-controls" role="group" aria-label="Step through demonstration">
              <button
                type="button"
                className="coach-demo-step-btn"
                data-testid="coach-demo-prev"
                aria-label="Previous demo move"
                title="Previous demo move (←)"
                disabled={demo.step <= 0}
                onClick={coach.stepDemoBack}
              >
                <StepIcon kind="prev" />
              </button>
              <span className="coach-demo-count" data-testid="coach-demo-count">
                {demo.step}/{demo.moves.length}
              </span>
              <button
                type="button"
                className="coach-demo-step-btn"
                data-testid="coach-demo-next"
                aria-label="Next demo move"
                title="Next demo move (→)"
                disabled={demo.step >= demo.moves.length}
                onClick={coach.stepDemoForward}
              >
                <StepIcon kind="next" />
              </button>
            </span>
            <button
              type="button"
              className="coach-demo-exit"
              data-testid="coach-demo-exit"
              onClick={coach.exitDemo}
            >
              {mode === 'practice' ? 'Back to drill' : 'Back to line'}
            </button>
          </div>
        )}

        <div className="coach-whisper-slot" aria-live="polite" aria-atomic="true">
          {showNotice && (
            <div className="coach-whisper" data-tone="notice" data-testid="coach-error">
              <span className="coach-whisper-text">{coach.errorMessage}</span>
              <button
                type="button"
                className="coach-whisper-dismiss"
                data-testid="coach-error-dismiss"
                aria-label="Dismiss Voice Coach message"
                onClick={coach.dismissError}
              >
                {'×'}
              </button>
            </div>
          )}
          {showWhisper && (
            <p className="coach-whisper" data-testid="coach-whisper">
              <span className="coach-whisper-dot" aria-hidden="true" />
              <span className="coach-whisper-text">{coach.statusWhisper}</span>
            </p>
          )}
        </div>
      </div>

      <div className="coach-stage-bottom" aria-live="polite" aria-atomic="true">
        {showSubtitle && (
          <p className="coach-subtitle" data-testid="coach-subtitle" key={coach.subtitle}>
            {coach.subtitle}
          </p>
        )}
      </div>
    </div>
  )
}
