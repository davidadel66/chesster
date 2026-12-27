import type { CSSProperties } from 'react'
import type { TutorContext } from '../tutor/context'
import { StepIcon } from './StepIcon'
import { buildQuickTriggers } from './useVoiceCoach'
import type { CoachPhase, VoiceCoachState } from './useVoiceCoach'

function isCoachBusy(phase: CoachPhase): boolean {
  return phase === 'transcribing' || phase === 'thinking' || phase === 'teaching' || phase === 'speaking'
}

function statusLabel(coach: VoiceCoachState): string {
  switch (coach.phase) {
    case 'thinking':
      return coach.statusWhisper ?? 'Thinking…'
    case 'teaching':
      return 'Teaching on board'
    case 'speaking':
      return 'Speaking'
    case 'transcribing':
      return 'Listening…'
    case 'listening':
      return 'Listening hands-free'
    default:
      if (coach.tutorMode && coach.micMuted) return 'Mic muted · auto-briefs on'
      return 'Hands-free voice coach'
  }
}

function OrbGlyph({ phase, tutorMode, micMuted }: { phase: CoachPhase; tutorMode: boolean; micMuted: boolean }) {
  if (phase === 'thinking' || phase === 'transcribing') {
    return (
      <svg className="coach-orb-dots" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="3.5" cy="8" r="1.5" fill="currentColor" />
        <circle cx="8" cy="8" r="1.5" fill="currentColor" />
        <circle cx="12.5" cy="8" r="1.5" fill="currentColor" />
      </svg>
    )
  }
  if (phase === 'teaching' || phase === 'speaking') {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
        <path d="M3 6.5v3" />
        <path d="M6.3 4.2v7.6" />
        <path d="M9.7 5.5v5" />
        <path d="M13 6.8v2.4" />
      </svg>
    )
  }
  if (tutorMode && micMuted) {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M8 2.5a2.2 2.2 0 0 1 2.2 2.2v3a2.2 2.2 0 0 1-2.2 2.2" />
        <path d="M5.8 5.8v1.9a2.2 2.2 0 0 0 2.2 2.2" />
        <path d="M12.5 8a4.5 4.5 0 0 1-1.2 3.1" />
        <path d="M3.5 8a4.5 4.5 0 0 0 5.7 4.3" />
        <path d="M2.5 2.5l11 11" />
      </svg>
    )
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5.5" y="2" width="5" height="7.5" rx="2.5" />
      <path d="M3.2 8.2a4.8 4.8 0 0 0 9.6 0" />
      <path d="M8 13v2" />
    </svg>
  )
}

function MicGlyph({ muted }: { muted: boolean }) {
  if (muted) {
    return (
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 3.6a2.1 2.1 0 0 1 4.1.6v3.3" />
        <path d="M5.9 6v1.6a2.1 2.1 0 0 0 2.8 2" />
        <path d="M3.4 8a4.6 4.6 0 0 0 6.8 4" />
        <path d="M12.6 8a4.6 4.6 0 0 1-.8 2.6" />
        <path d="M8 12.7v2" />
        <path d="M2.5 2.5l11 11" />
      </svg>
    )
  }
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5.5" y="2" width="5" height="7.5" rx="2.5" />
      <path d="M3.2 8.2a4.8 4.8 0 0 0 9.6 0" />
      <path d="M8 13v2" />
    </svg>
  )
}

export interface VoiceCoachPanelProps {
  coach: VoiceCoachState
  context: TutorContext
  mode: 'practice' | 'explore'
  /** Compact off-board band below the board footer on <1100px tablet/phone viewports. */
  compact?: boolean
}

/**
 * Off-board Coach Studio for Live Tutor (left rail on Practice desktop, top of Moves panel in Explore,
 * compact band below controls on narrow viewports).
 * Strictly zero text inputs, textareas, chat logs, or board-covering overlays.
 */
export function VoiceCoachPanel({ coach, context, mode, compact = false }: VoiceCoachPanelProps) {
  const isBusy = isCoachBusy(coach.phase)
  const isSpeaking = coach.phase === 'speaking' || coach.phase === 'teaching'
  const showBars = coach.phase === 'listening' || isSpeaking
  const level = coach.phase === 'listening' ? coach.micLevel : isSpeaking ? coach.outputLevel : 0
  const levelStyle = { '--coach-level': level.toFixed(3) } as CSSProperties
  const status = statusLabel(coach)
  const trigger = buildQuickTriggers(context)[0] ?? null
  const showSubtitle = coach.captionsOn && coach.subtitle !== null

  const boardSession =
    coach.whiteboard !== null
      ? {
          label: `Whiteboard · Beat ${coach.whiteboard.beatIndex + 1} of ${coach.whiteboard.beats.length}`,
          canPrev: coach.whiteboard.beatIndex > 0,
          canNext: coach.whiteboard.beatIndex < coach.whiteboard.beats.length - 1,
          prevLabel: 'Previous whiteboard beat',
          nextLabel: 'Next whiteboard beat',
          onPrev: coach.stepWhiteboardBack,
          onNext: coach.stepWhiteboardForward,
          onExit: coach.exitWhiteboard,
        }
      : coach.demo !== null
        ? {
            label: coach.demo.caption
              ? `${coach.demo.caption} · ${coach.demo.step}/${coach.demo.moves.length}`
              : `Whiteboard · ${coach.demo.step}/${coach.demo.moves.length}`,
            canPrev: coach.demo.step > 0,
            canNext: coach.demo.step < coach.demo.moves.length,
            prevLabel: 'Previous demo move',
            nextLabel: 'Next demo move',
            onPrev: coach.stepDemoBack,
            onNext: coach.stepDemoForward,
            onExit: coach.exitDemo,
          }
        : null

  const showTrigger = !isBusy && boardSession === null && trigger !== null

  const tutorToggle = (
    <button
      type="button"
      className="coach-tutor-toggle"
      data-testid="coach-tutor-toggle"
      aria-pressed={coach.tutorMode}
      title={coach.tutorMode ? 'Turn Live Tutor off (V)' : 'Turn Live Tutor on (V)'}
      onClick={coach.toggleTutorMode}
    >
      <span
        className="coach-orb"
        data-phase={coach.phase}
        data-tutor={coach.tutorMode ? 'on' : 'off'}
        style={levelStyle}
        aria-hidden="true"
      >
        <OrbGlyph phase={coach.phase} tutorMode={coach.tutorMode} micMuted={coach.micMuted} />
      </span>
      <span className="coach-tutor-label">Live Tutor</span>
    </button>
  )

  const tools = (
    <div className="coach-tools">
      {coach.tutorMode && (
        <button
          type="button"
          className="coach-tool coach-mic"
          data-testid="coach-mic-toggle"
          aria-pressed={!coach.micMuted}
          aria-label={coach.micMuted ? 'Unmute microphone' : 'Mute microphone'}
          title={coach.micMuted ? 'Unmute microphone' : 'Mute microphone'}
          onClick={coach.toggleMicMute}
        >
          <MicGlyph muted={coach.micMuted} />
        </button>
      )}
      <button
        type="button"
        className="coach-tool coach-cc"
        data-testid="coach-captions-toggle"
        aria-pressed={coach.captionsOn}
        aria-label="CC subtitles"
        title={coach.captionsOn ? 'Subtitles on (CC)' : 'Subtitles off (CC)'}
        onClick={coach.toggleCaptions}
      >
        CC
      </button>
      {coach.canReplay && !isBusy && (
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
      {isBusy && (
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
      )}
    </div>
  )

  const statusNode = (
    <div className="coach-status" data-testid="coach-status" data-active={showBars ? 'true' : undefined}>
      {showBars && (
        <span className="coach-bars" style={levelStyle} aria-hidden="true">
          <span className="coach-bar-seg" />
          <span className="coach-bar-seg" />
          <span className="coach-bar-seg" />
        </span>
      )}
      {!showBars && (coach.phase === 'thinking' || coach.phase === 'transcribing') && (
        <span className="coach-thinking-dot" aria-hidden="true" />
      )}
      <span className="coach-status-text">{status}</span>
    </div>
  )

  return (
    <div
      className={compact ? 'coach-studio coach-studio--compact' : 'coach-studio'}
      role="region"
      aria-label="Live Tutor"
      data-testid="coach-studio"
      data-phase={coach.phase}
      data-tutor={coach.tutorMode ? 'on' : 'off'}
      data-mode={mode}
    >
      {compact ? (
        <div className="coach-compact-row">
          {tutorToggle}
          {statusNode}
          {showTrigger && (
            <button
              type="button"
              className="coach-trigger"
              data-testid="coach-trigger"
              onClick={() => coach.askPrompt(trigger.prompt)}
            >
              {trigger.label}
            </button>
          )}
          {tools}
        </div>
      ) : (
        <>
          <div className="coach-studio-head">
            {tutorToggle}
            {tools}
          </div>
          <div className="coach-status-row">{statusNode}</div>
        </>
      )}

      {boardSession !== null && (
        <div
          className="coach-demo-banner"
          role="region"
          aria-label="Whiteboard playback"
          data-testid="coach-demo-banner"
        >
          <span className="coach-demo-label">{boardSession.label}</span>
          <div className="coach-demo-actions">
            <span className="coach-demo-controls" role="group" aria-label="Step through whiteboard">
              <button
                type="button"
                className="coach-demo-step-btn"
                data-testid="coach-demo-prev"
                aria-label={boardSession.prevLabel}
                title={`${boardSession.prevLabel} (←)`}
                disabled={!boardSession.canPrev}
                onClick={boardSession.onPrev}
              >
                <StepIcon kind="prev" />
              </button>
              <button
                type="button"
                className="coach-demo-step-btn"
                data-testid="coach-demo-next"
                aria-label={boardSession.nextLabel}
                title={`${boardSession.nextLabel} (→)`}
                disabled={!boardSession.canNext}
                onClick={boardSession.onNext}
              >
                <StepIcon kind="next" />
              </button>
            </span>
            <button
              type="button"
              className="coach-demo-exit"
              data-testid="coach-demo-exit"
              onClick={boardSession.onExit}
            >
              {mode === 'practice' ? 'Back to drill' : 'Back to line'}
            </button>
          </div>
        </div>
      )}

      {showSubtitle && (
        <p
          className="coach-subtitle"
          data-testid="coach-subtitle"
          data-speaking={isSpeaking ? 'true' : undefined}
          aria-live="polite"
          aria-atomic="true"
        >
          {coach.subtitle}
        </p>
      )}

      {coach.errorMessage !== null && (
        <div className="coach-notice" role="status" data-testid="coach-notice">
          <span className="coach-notice-text">{coach.errorMessage}</span>
          <button
            type="button"
            className="coach-notice-dismiss"
            data-testid="coach-notice-dismiss"
            aria-label="Dismiss coach notice"
            onClick={coach.dismissError}
          >
            {'×'}
          </button>
        </div>
      )}

      {!compact && showTrigger && (
        <div className="coach-fallback">
          <button
            type="button"
            className="coach-trigger"
            data-testid="coach-trigger"
            onClick={() => coach.askPrompt(trigger.prompt)}
          >
            {trigger.label}
          </button>
        </div>
      )}
    </div>
  )
}
