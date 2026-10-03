import { createContext } from 'react'

/** Lets PositionNode reach TreeCanvas's toggle handler without threading it through node data. */
export const TreeActionsContext = createContext<{ onToggle: (id: string) => void }>({ onToggle: () => {} })
