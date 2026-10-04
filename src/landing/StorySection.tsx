import type { ReactNode } from 'react'
import { useInView } from './useInView'

interface StorySectionProps {
  name: 'hero' | 'branches' | 'engine' | 'practice' | 'openings'
  className?: string
  children: (active: boolean) => ReactNode
}

/**
 * One landing section: `data-active` once it has been on screen (useInView), which starts its reveal
 * animation; the children get the same flag, so visuals can mount or start then.
 */
export function StorySection({ name, className, children }: StorySectionProps) {
  const [ref, active] = useInView<HTMLElement>()
  return (
    <section
      ref={ref}
      className={className ? `story-section ${className}` : 'story-section'}
      data-testid="landing-section"
      data-section={name}
      data-active={active ? 'true' : undefined}
    >
      {children(active)}
    </section>
  )
}

/** The eyebrow, serif h2 (with its italic phrase) and body copy of a story section. */
export function SectionText({
  eyebrow,
  title,
  italic,
  after = '.',
  children,
}: {
  eyebrow?: string
  title: string
  italic: string
  after?: string
  children: ReactNode
}) {
  return (
    <>
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h2 className="story-h2">
        {title} <em>{italic}</em>
        {after}
      </h2>
      {children}
    </>
  )
}
