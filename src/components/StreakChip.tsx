/** The study and gallery headers' streak (CONTEXT.md "Streak"): "N-day streak", shown from 1 day. */
export function StreakChip({ streak }: { streak: number }) {
  if (streak < 1) return null
  return (
    <span className="streak-chip" data-testid="streak-chip">
      {streak}-day streak
    </span>
  )
}
