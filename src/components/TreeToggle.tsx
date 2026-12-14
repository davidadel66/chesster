import type { Ref } from 'react'

/** "Tree" above Explore's board when the tree is a drawer (≤ 1180px): opens and closes it. */
export function TreeToggle({ ref, open, onClick }: { ref: Ref<HTMLButtonElement>; open: boolean; onClick: () => void }) {
  return (
    <button
      ref={ref}
      type="button"
      className="text-button tree-toggle"
      data-testid="tree-toggle"
      aria-expanded={open}
      aria-controls="opening-tree"
      onClick={onClick}
    >
      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <path d="M7 3.5v3M7 6.5H3v4M7 6.5h4v4" strokeLinejoin="round" />
        <circle cx="7" cy="2.5" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="3" cy="11.5" r="1.5" fill="currentColor" stroke="none" />
        <circle cx="11" cy="11.5" r="1.5" fill="currentColor" stroke="none" />
      </svg>
      Tree
    </button>
  )
}
