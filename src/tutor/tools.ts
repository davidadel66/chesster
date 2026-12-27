import { Chess } from 'chess.js'
import type { Color, PieceSymbol, Square } from 'chess.js'
import type { AnalysePositionOptions, PositionAnalysis, PositionLine } from '../game/engine'
import { finishedEval } from '../game/finished'
import type { Side } from '../openings'
import { buildChapterTree } from '../practice/chapterTree'
import type { ChapterTreeData, ChapterTreeNode } from '../practice/chapterTree'
import { chapterForNode, chaptersOf, currentChapter } from '../practice/chapters'
import { costOf, costVerdict, readCost } from '../practice/consequence'
import { givesAway } from '../practice/giveAway'
import { positionName } from '../practice/names'
import { emptyProgress, moveState } from '../progress/progress'
import type { Progress } from '../progress/progress'
import { formatEval, learnerMoveKey, moveKey, positionKey, povScore } from '../tree/annotations'
import { fenAfter, formatPercent, moveLabel, playUci, uciOf } from '../tree/format'
import { materialDiff } from '../tree/material'
import { oneTree } from '../tree/types'
import type { BandTree, EvalTable, Evaluation, NoteTable, OpeningTree, TreeNode } from '../tree/types'
import { redactTreeNodeId, resolveTreeLocation, resolveTreeNodeId } from './context'
import type { TutorContext } from './context'

export type MarkTone = 'accent' | 'good' | 'danger' | 'warn'

export interface BoardArrow {
  from: string
  to: string
  tone: MarkTone
}

export interface BoardSquareMark {
  square: string
  tone: MarkTone
}

export interface DemoFrame {
  uci: string
  san: string
  fen: string
}

export type CoachArrow = BoardArrow
export type CoachSquare = BoardSquareMark

export interface WhiteboardBeat {
  say: string
  startFen: string
  moves: DemoFrame[]
  arrows: CoachArrow[]
  squares: CoachSquare[]
  resetToStart: boolean
}

export type BoardDirective =
  | {
      type: 'marks'
      arrows: BoardArrow[]
      squares: BoardSquareMark[]
      clear?: boolean
    }
  | {
      type: 'demo'
      startFen: string
      moves: DemoFrame[]
      caption: string
    }
  | {
      type: 'whiteboard'
      startFen: string
      beats: WhiteboardBeat[]
    }
  | {
      type: 'navigate'
      action: 'scope_branch' | 'clear_scope' | 'jump_line'
      nodeId?: string
    }

export type ToolName =
  | 'inspect_position'
  | 'evaluate_move'
  | 'compare_moves'
  | 'compare_siblings'
  | 'get_chapter_overview'
  | 'draw_board_marks'
  | 'demonstrate_line'
  | 'teach_on_board'
  | 'navigate_practice'

export interface TutorToolSpec {
  type: 'function'
  function: {
    name: ToolName
    description: string
    parameters: Record<string, unknown>
  }
}

export type AnalysePositionFn = (fen: string, opts?: AnalysePositionOptions) => Promise<PositionAnalysis>

export interface TutorToolDeps {
  getContext: () => TutorContext
  tree: OpeningTree
  evals: EvalTable
  notes: NoteTable
  analysePosition: AnalysePositionFn
  onDirective?: (directive: BoardDirective) => void
  /** Optional chapter tree getter for navigation/overview (auto-built from `tree` when omitted). */
  getChapterTree?: () => ChapterTreeData | null
  /** Optional progress getter for completion/anti-spoiler checks (defaults to empty progress). */
  getProgress?: () => Progress
}

export interface TutorToolExecutor {
  execute: (name: string, rawArgs: string | Record<string, unknown>, signal?: AbortSignal) => Promise<string>
}

/** Tools that mutate UI/board visuals or practice navigation; run sequentially for deterministic choreography. */
export const DIRECTIVE_TOOL_NAMES: ReadonlySet<string> = new Set([
  'draw_board_marks',
  'demonstrate_line',
  'teach_on_board',
  'navigate_practice',
])

const SQUARE_RE = /^[a-h][1-8]$/
const UCI_RE = /^[a-h][1-8][a-h][1-8][qrbn]?$/
const VALID_TONES: ReadonlySet<string> = new Set(['accent', 'good', 'danger', 'warn'])
const MAX_ARROWS = 5
const MAX_SQUARES = 6
const MAX_DEMO_MOVES = 12
const MAX_WHITEBOARD_BEATS = 6
const MAX_WHITEBOARD_MOVES_PER_BEAT = 8
const DEFAULT_EVAL_DEPTH = 13

const PIECE_NAMES: Record<PieceSymbol, string> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
}

export const TUTOR_TOOL_SPECS: readonly TutorToolSpec[] = [
  {
    type: 'function',
    function: {
      name: 'inspect_position',
      description:
        'Inspect the exact piece placement, material balance, checks, legal moves, captures, and attacked/undefended pieces on the board. Call this before describing board geometry or tactics.',
      parameters: {
        type: 'object',
        properties: {
          fen: {
            type: 'string',
            description: 'Optional FEN to inspect; defaults to the current board position.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'evaluate_move',
      description:
        'Validate a candidate move (SAN or UCI) and evaluate it with Stockfish and precomputed opening evals, returning exact evaluation, delta, and the opponent best counter-line.',
      parameters: {
        type: 'object',
        properties: {
          move: {
            type: 'string',
            description: 'Candidate move in SAN (e.g. "Ba4", "Bxf7+", "O-O") or UCI (e.g. "b5a4").',
          },
          fen: {
            type: 'string',
            description: 'Optional FEN where the move is played; defaults to the current board position.',
          },
          depth: {
            type: 'number',
            description: 'Optional Stockfish depth (6..18, default 13).',
          },
        },
        required: ['move'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'compare_moves',
      description:
        'Evaluate 2 to 4 candidate moves side by side with Stockfish, returning them ranked from best to worst for the side to move with exact evals, deltas, and counter-lines.',
      parameters: {
        type: 'object',
        properties: {
          moves: {
            type: 'array',
            items: { type: 'string' },
            minItems: 2,
            maxItems: 4,
            description: '2 to 4 candidate moves in SAN or UCI.',
          },
          fen: {
            type: 'string',
            description: 'Optional FEN; defaults to the current board position.',
          },
          depth: {
            type: 'number',
            description: 'Optional Stockfish depth (6..18, default 13).',
          },
        },
        required: ['moves'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'compare_siblings',
      description:
        'Compare two sibling branches at the current opening fork using tree notes, evals, and Stockfish cross-evaluation (swapping replies between the two branches to prove why they diverge).',
      parameters: {
        type: 'object',
        properties: {
          branchA: {
            type: 'string',
            description: 'Optional nodeId, opponent move (e.g. "8…Bb7" or "Bb7"), or variation name for the first branch.',
          },
          branchB: {
            type: 'string',
            description: 'Optional nodeId, opponent move (e.g. "8…Rb8" or "Rb8"), or variation name for the second branch.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_chapter_overview',
      description:
        'Get a structured, spoiler-free overview of the active chapter sub-branches, variation names, popularity shares, and learner completion counts.',
      parameters: {
        type: 'object',
        properties: {},
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'draw_board_marks',
      description:
        'Draw visual arrows and highlighted squares on the board while speaking to illustrate threats, pins, target squares, or piece paths. Max 5 arrows and 6 squares.',
      parameters: {
        type: 'object',
        properties: {
          arrows: {
            type: 'array',
            maxItems: 5,
            items: {
              type: 'object',
              properties: {
                from: { type: 'string', description: 'Origin square (a1..h8).' },
                to: { type: 'string', description: 'Target square (a1..h8).' },
                tone: {
                  type: 'string',
                  enum: ['accent', 'good', 'danger', 'warn'],
                  description: 'Visual highlight tone.',
                },
              },
              required: ['from', 'to'],
              additionalProperties: false,
            },
          },
          squares: {
            type: 'array',
            maxItems: 6,
            items: {
              type: 'object',
              properties: {
                square: { type: 'string', description: 'Board square (a1..h8).' },
                tone: {
                  type: 'string',
                  enum: ['accent', 'good', 'danger', 'warn'],
                  description: 'Visual highlight tone.',
                },
              },
              required: ['square'],
              additionalProperties: false,
            },
          },
          clear: {
            type: 'boolean',
            description: 'Set true to clear existing coach marks.',
          },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'demonstrate_line',
      description:
        'Play an animated sequence of verified legal moves on the board to show a tactical refutation or concrete continuation.',
      parameters: {
        type: 'object',
        properties: {
          moves: {
            type: 'array',
            items: { type: 'string' },
            minItems: 1,
            maxItems: 12,
            description: 'Sequential legal moves in SAN or UCI.',
          },
          startFen: {
            type: 'string',
            description: 'Optional starting FEN; defaults to the current board position.',
          },
          caption: {
            type: 'string',
            description: 'Short spoken-style caption describing what the line demonstrates.',
          },
        },
        required: ['moves'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'teach_on_board',
      description:
        'Choreograph a beat-by-beat whiteboard explanation synced with voice narration. Each beat speaks `say` aloud while drawing arrows/squares and animating verified legal moves on the board; set `resetToStart: true` on a beat to rewind back to `startFen` and compare an alternative line side by side. 1 to 6 beats.',
      parameters: {
        type: 'object',
        properties: {
          startFen: {
            type: 'string',
            description: 'Optional starting FEN; defaults to the current board position.',
          },
          beats: {
            type: 'array',
            minItems: 1,
            maxItems: 6,
            description: 'Ordered teaching beats (1 to 6) narrated and animated on the board.',
            items: {
              type: 'object',
              properties: {
                say: {
                  type: 'string',
                  description:
                    'Natural spoken sentence(s) for this beat (no markdown, move numbers, or compressed SAN punctuation).',
                },
                resetToStart: {
                  type: 'boolean',
                  description:
                    'Set true to rewind the board back to startFen before applying this beat’s marks and moves.',
                },
                moves: {
                  type: 'array',
                  maxItems: 8,
                  items: { type: 'string' },
                  description: 'Optional sequential legal moves (SAN or UCI) to animate during this beat.',
                },
                arrows: {
                  type: 'array',
                  maxItems: 5,
                  items: {
                    type: 'object',
                    properties: {
                      from: { type: 'string', description: 'Origin square (a1..h8).' },
                      to: { type: 'string', description: 'Target square (a1..h8).' },
                      tone: {
                        type: 'string',
                        enum: ['accent', 'good', 'danger', 'warn'],
                        description: 'Visual highlight tone.',
                      },
                    },
                    required: ['from', 'to'],
                    additionalProperties: false,
                  },
                },
                squares: {
                  type: 'array',
                  maxItems: 6,
                  items: {
                    type: 'object',
                    properties: {
                      square: { type: 'string', description: 'Board square (a1..h8).' },
                      tone: {
                        type: 'string',
                        enum: ['accent', 'good', 'danger', 'warn'],
                        description: 'Visual highlight tone.',
                      },
                    },
                    required: ['square'],
                    additionalProperties: false,
                  },
                },
              },
              required: ['say'],
              additionalProperties: false,
            },
          },
        },
        required: ['beats'],
        additionalProperties: false,
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'navigate_practice',
      description:
        'Focus Practice on a chapter sub-branch, clear the active branch scope, or jump directly to drilling a specific line.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: ['scope_branch', 'clear_scope', 'jump_line'],
          },
          nodeId: {
            type: 'string',
            description: 'Chapter tree nodeId (required for scope_branch and jump_line).',
          },
        },
        required: ['action'],
        additionalProperties: false,
      },
    },
  },
]

function parseArgsObject(rawArgs: string | Record<string, unknown> | undefined): Record<string, unknown> {
  if (!rawArgs) return {}
  if (typeof rawArgs === 'string') {
    try {
      const parsed: unknown = JSON.parse(rawArgs)
      return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : {}
    } catch {
      return {}
    }
  }
  return rawArgs
}

/** Short, ephemeral status whisper shown on the Coach Orb while a tool executes. */
export function toolStatusLabel(name: string, rawArgs?: Record<string, unknown> | string): string {
  const args = parseArgsObject(rawArgs)
  switch (name) {
    case 'inspect_position':
      return 'Reading the board…'
    case 'evaluate_move': {
      const move = typeof args.move === 'string' && args.move.trim() ? args.move.trim() : null
      return move ? `Checking ${move} with Stockfish…` : 'Checking move with Stockfish…'
    }
    case 'compare_moves': {
      const moves = Array.isArray(args.moves)
        ? args.moves.filter((m): m is string => typeof m === 'string' && m.trim().length > 0).map((m) => m.trim())
        : []
      if (moves.length >= 2) return `Comparing ${moves.slice(0, 3).join(' vs ')}…`
      return 'Comparing candidate moves…'
    }
    case 'compare_siblings':
      return 'Comparing sibling lines…'
    case 'get_chapter_overview':
      return 'Scanning chapter branches…'
    case 'draw_board_marks':
      return 'Drawing board highlights…'
    case 'demonstrate_line':
      return 'Preparing board demonstration…'
    case 'teach_on_board':
      return 'Preparing whiteboard…'
    case 'navigate_practice':
      return 'Updating practice focus…'
    default:
      return 'Thinking…'
  }
}

interface ParsedMove {
  uci: string
  san: string
  from: string
  to: string
  fenAfter: string
}

/** Strips leading move numbers ("9.Ba4", "8…Bb7") and trailing NAG glyphs ("!", "?") from a candidate move string. */
function cleanMoveToken(raw: string): string {
  return raw
    .trim()
    .replace(/^\d+\s*(?:\.{1,3}|…)\s*/, '')
    .replace(/[!?]+$/, '')
    .trim()
}

function parseMoveOnFen(fen: string, rawMove: string): ParsedMove | null {
  const token = cleanMoveToken(rawMove)
  if (!token) return null
  const chess = new Chess(fen)

  // 1. Try standard lowercase UCI first (e.g. "b5a4", "e7e8q"). Never matches uppercase SAN like "B5a4".
  if (UCI_RE.test(token)) {
    try {
      const m = playUci(chess, token)
      return { uci: uciOf(m), san: m.san, from: m.from, to: m.to, fenAfter: chess.fen() }
    } catch {
      // Fall through to SAN matching.
    }
  }

  // 2. Try standard SAN via chess.js (normalize 0-0 / 0-0-0).
  const normalizedSan = token.replace(/^0-0-0/i, 'O-O-O').replace(/^0-0/i, 'O-O')
  try {
    const m = chess.move(normalizedSan)
    return { uci: uciOf(m), san: m.san, from: m.from, to: m.to, fenAfter: chess.fen() }
  } catch {
    const stripped = normalizedSan.replace(/[+#]+$/, '')
    const legal = chess.moves({ verbose: true })

    // 3. Case-sensitive check/mate-stripped match first (preserves Bishop "B" vs b-pawn "b").
    const exact = legal.find((m) => m.san.replace(/[+#]+$/, '') === stripped)
    if (exact) {
      const played = chess.move(exact)
      return { uci: uciOf(played), san: played.san, from: played.from, to: played.to, fenAfter: chess.fen() }
    }

    // 4. Case-insensitive fallback, NEVER folding uppercase "B" (Bishop) onto a b-pawn move or a b-pawn move onto a Bishop.
    const targetLower = stripped.toLowerCase()
    const explicitBishop = stripped.startsWith('B')
    const explicitBPawn = /^b(?:x|[1-8])/.test(stripped)
    const hit = legal.find((m) => {
      if (explicitBishop && m.piece !== 'b') return false
      if (explicitBPawn && m.piece !== 'p') return false
      return m.san.replace(/[+#]+$/, '').toLowerCase() === targetLower
    })
    if (!hit) return null
    const played = chess.move(hit)
    return { uci: uciOf(played), san: played.san, from: played.from, to: played.to, fenAfter: chess.fen() }
  }
}

function lineToEvaluation(line: PositionLine | undefined): Evaluation | null {
  if (!line) return null
  if (line.mate !== undefined) return { mate: line.mate }
  if (line.scoreCp !== undefined) return { cp: line.scoreCp }
  return null
}

function evalToPawnsWhite(ev: Evaluation | null): number | null {
  if (!ev || !('cp' in ev)) return null
  return Math.round(ev.cp) / 100
}

function evalToPawnsFor(ev: Evaluation | null, side: Side): number | null {
  const white = evalToPawnsWhite(ev)
  if (white === null) return null
  return side === 'white' ? white : Math.round(-white * 100) / 100
}

function evalDeltaForMoverPawns(before: Evaluation | null, after: Evaluation | null, mover: Side): number | null {
  if (!before || !after) return null
  if ('cp' in before && 'cp' in after) {
    const beforePov = povScore(before, mover)
    const afterPov = povScore(after, mover)
    return Math.round(afterPov - beforePov) / 100
  }
  return null
}

function precomputedEval(evals: EvalTable, fen: string): Evaluation | null {
  const key = positionKey(fen)
  return Object.hasOwn(evals.evals, key) ? evals.evals[key] : null
}

function noteForKey(notes: NoteTable, key: string): string | null {
  return Object.hasOwn(notes.notes, key) ? notes.notes[key] : null
}

/** Finds the repertoire learner move UCI/SAN expected at `fen` if `fen` matches an in-tree learner-to-move position. */
function repertoireMoveAtFen(
  tree: OpeningTree,
  band: BandTree,
  ctx: TutorContext,
  fen: string,
): { uci: string; san: string; key: string } | null {
  const targetPos = positionKey(fen)

  // Fast path: check current context position via tree walk.
  if (targetPos === positionKey(ctx.position.fen)) {
    const loc = resolveTreeLocation(tree, ctx.position.movesUci)
    if (loc.expectedLearnerUci && loc.expectedLearnerSan) {
      return {
        uci: loc.expectedLearnerUci,
        san: loc.expectedLearnerSan,
        key: moveKey(fen, loc.expectedLearnerUci),
      }
    }
  }

  // Fallback scan across tree nodes whose pre-learner position matches `fen`.
  for (const node of Object.values(band.nodes)) {
    if (node.parentId === null || !node.opponentMove || !node.learnerMove) continue
    const parent = band.nodes[node.parentId]
    try {
      const afterOpp = fenAfter(parent.fen, node.opponentMove.uci)
      if (positionKey(afterOpp) === targetPos) {
        return {
          uci: node.learnerMove.uci,
          san: node.learnerMove.san,
          key: moveKey(afterOpp, node.learnerMove.uci),
        }
      }
    } catch {
      // Ignore malformed node
    }
  }
  return null
}

function buildInspectPayload(fen: string) {
  const chess = new Chess(fen)
  const turn: Side = chess.turn() === 'w' ? 'white' : 'black'
  const sideColor: Color = chess.turn()
  const oppColor: Color = sideColor === 'w' ? 'b' : 'w'
  const board = chess.board()

  const pieces = {
    white: { king: [] as string[], queen: [] as string[], rook: [] as string[], bishop: [] as string[], knight: [] as string[], pawn: [] as string[] },
    black: { king: [] as string[], queen: [] as string[], rook: [] as string[], bishop: [] as string[], knight: [] as string[], pawn: [] as string[] },
  }

  const sideToMoveAttacked: Array<{ piece: string; square: string; attackers: string[]; defenders: string[]; undefended: boolean }> = []
  const opponentAttacked: Array<{ piece: string; square: string; attackers: string[]; defenders: string[]; undefended: boolean }> = []

  for (const row of board) {
    for (const cell of row) {
      if (!cell) continue
      const bucket = cell.color === 'w' ? pieces.white : pieces.black
      const name = PIECE_NAMES[cell.type] as keyof typeof bucket
      bucket[name].push(cell.square)

      if (cell.type === 'k') continue
      const sq = cell.square as Square
      if (cell.color === sideColor) {
        const attackers = chess.attackers(sq, oppColor)
        if (attackers.length > 0) {
          const defenders = chess.attackers(sq, sideColor)
          sideToMoveAttacked.push({
            piece: PIECE_NAMES[cell.type],
            square: sq,
            attackers,
            defenders,
            undefended: defenders.length === 0,
          })
        }
      } else {
        const attackers = chess.attackers(sq, sideColor)
        if (attackers.length > 0) {
          const defenders = chess.attackers(sq, oppColor)
          opponentAttacked.push({
            piece: PIECE_NAMES[cell.type],
            square: sq,
            attackers,
            defenders,
            undefended: defenders.length === 0,
          })
        }
      }
    }
  }

  const verboseMoves = chess.moves({ verbose: true })
  const legalMovesSan = verboseMoves.map((m) => m.san)
  const captures = verboseMoves.filter((m) => m.captured !== undefined).map((m) => m.san)
  const checks = verboseMoves.filter((m) => m.san.includes('+') || m.san.includes('#')).map((m) => m.san)
  const mat = materialDiff(fen)

  return {
    fen,
    turn,
    inCheck: chess.inCheck(),
    isCheckmate: chess.isCheckmate(),
    isStalemate: chess.isStalemate(),
    isDraw: chess.isDraw(),
    material: {
      scoreWhitePawns: mat.score,
      whiteAhead: mat.white,
      blackAhead: mat.black,
    },
    pieces,
    legalMovesCount: legalMovesSan.length,
    legalMovesSan,
    captures,
    checks,
    tacticalTargets: {
      sideToMoveAttacked,
      opponentAttacked,
    },
  }
}

function clampDepth(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return DEFAULT_EVAL_DEPTH
  return Math.max(6, Math.min(18, Math.floor(raw)))
}

function findForkParent(band: BandTree, tree: OpeningTree, ctx: TutorContext): TreeNode | null {
  const loc = resolveTreeLocation(tree, ctx.position.movesUci)
  if (loc.nodeId && Object.hasOwn(band.nodes, loc.nodeId)) {
    const cur = band.nodes[loc.nodeId]
    if (loc.afterLearnerMove && cur.children.length >= 2) return cur
    let pId = cur.parentId
    while (pId !== null) {
      const parent = band.nodes[pId]
      if (parent.children.length >= 2) return parent
      pId = parent.parentId
    }
  }
  const root = band.nodes[band.rootId]
  return root.children.length >= 2 ? root : null
}

function matchSiblingNode(
  band: BandTree,
  tree: OpeningTree,
  forkParent: TreeNode,
  query: string,
): TreeNode | null {
  const trimmed = query.trim()
  if (!trimmed) return null

  // 1. Direct or redacted nodeId match
  const resolved = resolveTreeNodeId(band, trimmed)
  if (resolved && forkParent.children.includes(resolved)) return band.nodes[resolved]

  const cleanedMove = cleanMoveToken(trimmed).toLowerCase()
  const lowerQuery = trimmed.toLowerCase()

  for (const cid of forkParent.children) {
    const node = band.nodes[cid]
    const opp = node.opponentMove
    if (!opp) continue
    const label = moveLabel(forkParent.ply, opp.san).toLowerCase()
    if (
      opp.san.toLowerCase() === cleanedMove ||
      opp.uci.toLowerCase() === cleanedMove ||
      label === lowerQuery ||
      label.replace('…', '...') === lowerQuery
    ) {
      return node
    }
  }

  // 2. Variation name substring match
  for (const cid of forkParent.children) {
    const node = band.nodes[cid]
    const title = positionName(tree, cid).title.toLowerCase()
    const full = (node.opening?.name ?? '').toLowerCase()
    if (title.includes(lowerQuery) || full.includes(lowerQuery)) return node
  }
  return null
}

function resolveChapterTreeForTools(deps: TutorToolDeps, ctx: TutorContext): ChapterTreeData | null {
  const fromGetter = deps.getChapterTree?.()
  if (fromGetter) return fromGetter
  const progress = deps.getProgress?.() ?? emptyProgress()
  const band = oneTree(deps.tree)
  const loc = resolveTreeLocation(deps.tree, ctx.position.movesUci)
  const rawChapterNode = ctx.chapter ? resolveTreeNodeId(band, ctx.chapter.nodeId) : null
  const chapterId =
    (rawChapterNode ? chapterForNode(deps.tree, rawChapterNode) : null) ??
    (loc.nodeId && loc.nodeId !== 'root' ? chapterForNode(deps.tree, loc.nodeId) : null) ??
    currentChapter(deps.tree, progress)
  if (!chapterId) return null
  const chapter = chaptersOf(deps.tree).find((c) => c.id === chapterId)
  if (!chapter) return null
  return buildChapterTree({
    tree: deps.tree,
    chapter,
    progress,
    plan: [],
    activeLeafId: loc.nodeId,
  })
}

function summarizeChapterNode(
  node: ChapterTreeNode,
  band: BandTree,
  answerHidden: boolean,
  maxDepth: number,
  activeUnansweredNodeId: string | null,
  hiddenAsked: { san: string; to: string } | null,
): Record<string, unknown> {
  const chainIdx =
    answerHidden && activeUnansweredNodeId !== null ? node.chainIds.indexOf(activeUnansweredNodeId) : -1
  const containsUnanswered = chainIdx >= 0
  const effectiveId =
    containsUnanswered && activeUnansweredNodeId !== null ? activeUnansweredNodeId : node.nodeId
  const effectiveLabel =
    containsUnanswered && chainIdx < node.chainIds.length - 1
      ? node.moves.slice(0, chainIdx + 1).join(' · ')
      : node.moveLabel
  const safeId = answerHidden ? redactTreeNodeId(band, effectiveId) : effectiveId
  const safeName =
    node.name && answerHidden && hiddenAsked && givesAway(node.name, hiddenAsked) ? null : node.name
  const safeFullName =
    answerHidden && hiddenAsked && givesAway(node.fullName, hiddenAsked) ? effectiveLabel : node.fullName
  // Never expose future child branches strictly below the currently unanswered Practice move.
  const showChildren = !containsUnanswered && node.children.length > 0 && node.depth < maxDepth

  return {
    nodeId: safeId,
    moveLabel: effectiveLabel,
    name: safeName,
    fullName: safeFullName,
    share: formatPercent(node.share),
    doneCount: node.doneCount,
    totalCount: node.totalCount,
    isActive: node.hasActive,
    isScoped: node.isScoped,
    isLeaf: node.leafId !== null,
    status: node.status,
    ...(showChildren
      ? {
          children: node.children.map((c) =>
            summarizeChapterNode(c, band, answerHidden, maxDepth, activeUnansweredNodeId, hiddenAsked),
          ),
        }
      : {}),
  }
}

function chapterContainsNode(root: ChapterTreeNode, canonicalNodeId: string): boolean {
  if (root.nodeId === canonicalNodeId || root.chainIds.includes(canonicalNodeId)) return true
  return root.children.some((c) => chapterContainsNode(c, canonicalNodeId))
}

function descendantLeafIds(band: BandTree, nodeId: string): string[] {
  const node = band.nodes[nodeId]
  if (!node) return []
  if (node.children.length === 0) return [nodeId]
  return node.children.flatMap((c) => descendantLeafIds(band, c))
}

function parseBoardArrows(
  rawArrows: unknown[],
): { ok: true; arrows: BoardArrow[]; truncated: boolean } | { ok: false; error: string } {
  const arrows: BoardArrow[] = []
  const seenArrows = new Set<string>()
  for (const item of rawArrows) {
    if (typeof item !== 'object' || item === null) {
      return { ok: false, error: 'Each arrow must be an object with "from" and "to".' }
    }
    const rec = item as Record<string, unknown>
    const from = typeof rec.from === 'string' ? rec.from.trim().toLowerCase() : ''
    const to = typeof rec.to === 'string' ? rec.to.trim().toLowerCase() : ''
    const toneRaw = typeof rec.tone === 'string' ? rec.tone : 'accent'
    if (!SQUARE_RE.test(from) || !SQUARE_RE.test(to)) {
      return { ok: false, error: `Invalid arrow square coordinates: from="${from}", to="${to}".` }
    }
    if (from === to) {
      return { ok: false, error: `Arrow origin and target cannot be the same square "${from}".` }
    }
    if (!VALID_TONES.has(toneRaw)) {
      return { ok: false, error: `Invalid mark tone "${toneRaw}".` }
    }
    const key = `${from}-${to}-${toneRaw}`
    if (seenArrows.has(key)) continue
    seenArrows.add(key)
    if (arrows.length < MAX_ARROWS) {
      arrows.push({ from, to, tone: toneRaw as MarkTone })
    }
  }
  return { ok: true, arrows, truncated: rawArrows.length > MAX_ARROWS }
}

function parseBoardSquares(
  rawSquares: unknown[],
): { ok: true; squares: BoardSquareMark[]; truncated: boolean } | { ok: false; error: string } {
  const squares: BoardSquareMark[] = []
  const seenSquares = new Set<string>()
  for (const item of rawSquares) {
    if (typeof item !== 'object' || item === null) {
      return { ok: false, error: 'Each square highlight must be an object with "square".' }
    }
    const rec = item as Record<string, unknown>
    const square = typeof rec.square === 'string' ? rec.square.trim().toLowerCase() : ''
    const toneRaw = typeof rec.tone === 'string' ? rec.tone : 'accent'
    if (!SQUARE_RE.test(square)) {
      return { ok: false, error: `Invalid square coordinate: "${square}".` }
    }
    if (!VALID_TONES.has(toneRaw)) {
      return { ok: false, error: `Invalid mark tone "${toneRaw}".` }
    }
    if (seenSquares.has(square)) continue
    seenSquares.add(square)
    if (squares.length < MAX_SQUARES) {
      squares.push({ square, tone: toneRaw as MarkTone })
    }
  }
  return { ok: true, squares, truncated: rawSquares.length > MAX_SQUARES }
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function hasHiddenAnswerArrow(arrows: readonly BoardArrow[], hiddenUci: string): boolean {
  if (hiddenUci.length < 4) return false
  const from = hiddenUci.slice(0, 2).toLowerCase()
  const to = hiddenUci.slice(2, 4).toLowerCase()
  return arrows.some((a) => a.from === from && a.to === to)
}

/**
 * Checks whether `text` (such as a `teach_on_board` beat's `say` narration) names the hidden Practice
 * repertoire move by raw UCI, SAN (`Nxf7`, `Ba4`, `O-O`, `exd5`), or explicit spoken move form
 * (`"knight takes f7"`, `"bishop to a4"`, `"castles kingside"`), while still allowing strategic
 * target-square mentions like `"Look at the weak f7 square"`.
 */
function mentionsHiddenMove(text: string, fen: string, hiddenRep: { uci: string; san: string }): boolean {
  const from = hiddenRep.uci.slice(0, 2).toLowerCase()
  const to = hiddenRep.uci.slice(2, 4).toLowerCase()
  const sanCore = hiddenRep.san.replace(/[+#]+$/, '')

  // 1. Raw UCI coordinates (e.g. "g5f7", "b5a4")
  if (new RegExp(`\\b${from}${to}\\b`, 'i').test(text)) return true

  // 2. Castling (SAN + natural spoken forms)
  if (sanCore === 'O-O') {
    if (/(?<![A-Za-z0-9])(?:O-O|0-0)(?!-O|-0)(?![A-Za-z0-9])/i.test(text)) return true
    if (/\b(?:castl(?:e|es|ing)\s+(?:kingside|short)|short\s+castl(?:e|es|ing))\b/i.test(text)) return true
    return false
  }
  if (sanCore === 'O-O-O') {
    if (/(?<![A-Za-z0-9])(?:O-O-O|0-0-0)(?![A-Za-z0-9])/i.test(text)) return true
    if (/\b(?:castl(?:e|es|ing)\s+(?:queenside|long)|long\s+castl(?:e|es|ing))\b/i.test(text)) return true
    return false
  }

  // Inspect moving piece from FEN
  let pieceType: PieceSymbol | null = null
  try {
    pieceType = new Chess(fen).get(from as Square)?.type ?? null
  } catch {
    pieceType = null
  }
  const isCapture = sanCore.includes('x')
  const fromFile = from[0]

  // 3. Non-pawn piece moves (SAN + explicit spoken forms)
  if (pieceType && pieceType !== 'p') {
    const pieceWord = PIECE_NAMES[pieceType]
    // Exact case-sensitive SAN (preserves Bishop "B" vs b-pawn "b"), plus case-insensitive when unambiguous (N/Q/R/K or capture)
    if (new RegExp(`(?<![A-Za-z0-9])${escapeRegex(sanCore)}(?![A-Za-z0-9])`).test(text)) return true
    if (
      (pieceType !== 'b' || isCapture) &&
      new RegExp(`(?<![A-Za-z0-9])${escapeRegex(sanCore)}(?![A-Za-z0-9])`, 'i').test(text)
    ) {
      return true
    }
    // Spoken move forms: "knight takes f7", "knight to f7", "bishop to a4", "bishop retreats to a4", "knight f7", etc.
    const spokenMoveRe = new RegExp(
      `\\b${pieceWord}(?:\\s+(?:from|on)\\s+${from}|\\s+${fromFile})?\\s+(?:(?:to|takes(?:\\s+on)?|captures(?:\\s+on)?|moves\\s+to|goes\\s+to|jumps\\s+to|retreats\\s+to|drops\\s+to|lands\\s+on|sacs\\s+on|sacrifices\\s+on)\\s+)?${to}\\b`,
      'i',
    )
    if (spokenMoveRe.test(text)) return true
    return false
  }

  // 4. Pawn captures (e.g. "exd5", "e takes d5", "pawn takes d5")
  if (isCapture) {
    if (new RegExp(`(?<![A-Za-z0-9])${fromFile}x${to}(?![A-Za-z0-9])`, 'i').test(text)) return true
    if (
      new RegExp(
        `\\b(?:${fromFile}(?:-?pawn)?|pawn)\\s+(?:takes|captures)(?:\\s+on)?\\s+${to}\\b`,
        'i',
      ).test(text)
    ) {
      return true
    }
    return false
  }

  // 5. Pawn pushes (e.g. "play d4", "push d4", "pawn to d4", "6.d4") — still permits "control the d4 square"
  const spokenPawnPushRe = new RegExp(
    `(?:\\b(?:play|push|advance|move)\\s+(?:the\\s+)?(?:${fromFile}\\s+)?(?:pawn\\s+to\\s+)?${to}\\b|\\b(?:${fromFile}[- ]?)?pawn\\s+(?:to|pushes\\s+to|advances\\s+to)\\s+${to}\\b|\\b\\d+\\s*(?:\\.{1,3}|…)\\s*${to}\\b)`,
    'i',
  )
  return spokenPawnPushRe.test(text)
}

/**
 * Creates the deterministic chess tool executor used by the Voice Chess Coach harness.
 * All chess facts are grounded strictly in `chess.js`, `OpeningTree`, `evals`, `notes`, and local Stockfish WASM.
 */
export function createTutorToolExecutor(deps: TutorToolDeps): TutorToolExecutor {
  const { getContext, tree, evals, notes, analysePosition, onDirective } = deps
  const band = oneTree(tree)

  async function resolvePositionEval(
    fen: string,
    depth: number,
    needPv: boolean,
    signal?: AbortSignal,
  ): Promise<{ ev: Evaluation | null; pvSan: string[]; pvUci: string[]; depth: number | null; source: 'finished' | 'table' | 'stockfish' }> {
    const over = finishedEval(fen)
    if (over) return { ev: over, pvSan: [], pvUci: [], depth: 0, source: 'finished' }

    const tableEv = precomputedEval(evals, fen)
    if (tableEv && !needPv) {
      return { ev: tableEv, pvSan: [], pvUci: [], depth: evals.depth, source: 'table' }
    }

    const analysis = await analysePosition(fen, { depth, multiPv: 1, signal })
    const top = analysis.lines[0]
    const sfEv = lineToEvaluation(top)
    // Prefer higher-depth precomputed table score if available while keeping live Stockfish PV.
    return {
      ev: tableEv ?? sfEv,
      pvSan: top?.pvSan ?? [],
      pvUci: top?.pvUci ?? [],
      depth: top?.depth ?? (tableEv ? evals.depth : null),
      source: sfEv ? 'stockfish' : tableEv ? 'table' : 'stockfish',
    }
  }

  async function evaluateSingleMove(
    fen: string,
    rawMove: string,
    depth: number,
    ctx: TutorContext,
    beforeCache?: { ev: Evaluation | null; bestSan: string | null },
    signal?: AbortSignal,
  ) {
    const chess = new Chess(fen)
    const mover: Side = chess.turn() === 'w' ? 'white' : 'black'
    const parsed = parseMoveOnFen(fen, rawMove)
    if (!parsed) {
      return {
        ok: false as const,
        move: rawMove,
        error: `Illegal move "${rawMove}" in this position.`,
        legalMovesSan: chess.moves(),
      }
    }

    const answerHidden = ctx.repertoire.answerHidden
    const hiddenPosKey = positionKey(ctx.position.fen)
    // Guard repertoire metadata for ALL FENs while answerHidden is true (prevents 1-ply-earlier or branch fishing).
    const guardRepertoire = answerHidden
    // Guard counter-line if evaluating an earlier move lands right on the hidden position (otherwise PV[0] leaks the answer!).
    const landsOnHiddenPos = answerHidden && positionKey(parsed.fenAfter) === hiddenPosKey
    const rep = repertoireMoveAtFen(tree, band, ctx, fen)

    // Baseline before-move eval (never reveal beforeBestMove when answerHidden is true!)
    let beforeEv: Evaluation | null
    let beforeBestSan: string | null = null
    if (beforeCache) {
      beforeEv = beforeCache.ev
      beforeBestSan = beforeCache.bestSan
    } else {
      const beforeRes = await resolvePositionEval(fen, depth, !guardRepertoire, signal)
      beforeEv = beforeRes.ev
      beforeBestSan = !guardRepertoire ? (beforeRes.pvSan[0] ?? null) : null
    }

    // After-move eval + opponent's exact best counter-line (skip PV if landing right on the hidden position)
    const afterRes = await resolvePositionEval(parsed.fenAfter, depth, !landsOnHiddenPos, signal)
    const afterEv = afterRes.ev
    const opponent: Side = mover === 'white' ? 'black' : 'white'

    const deltaForMover = evalDeltaForMoverPawns(beforeEv, afterEv, mover)
    const tableCost = readCost(evals.costs, fen, parsed.uci)
    const repAfterEv = rep ? precomputedEval(evals, fenAfter(fen, rep.uci)) : null
    const computedCost =
      tableCost ?? (repAfterEv && afterEv ? costVerdict(costOf(repAfterEv, afterEv, mover)) : null)

    const moveNote = !guardRepertoire ? noteForKey(notes, moveKey(fen, parsed.uci)) : null

    return {
      ok: true as const,
      sortScore: afterEv ? povScore(afterEv, mover) : -Infinity,
      payload: {
        ok: true as const,
        moveSan: parsed.san,
        moveUci: parsed.uci,
        mover,
        fenAfter: parsed.fenAfter,
        evalBeforeFormatted: beforeEv ? formatEval(beforeEv) : null,
        evalAfterFormatted: afterEv ? formatEval(afterEv) : null,
        evalAfterWhitePawns: evalToPawnsWhite(afterEv),
        evalAfterForMoverPawns: evalToPawnsFor(afterEv, mover),
        evalAfterSideToMovePawns: evalToPawnsFor(afterEv, opponent),
        evalDeltaForMoverPawns: deltaForMover,
        costVerdict: computedCost ? { kind: computedCost.kind, lossCp: computedCost.loss } : null,
        bestCounterLineSan: landsOnHiddenPos ? [] : afterRes.pvSan.slice(0, 6),
        bestCounterLineUci: landsOnHiddenPos ? [] : afterRes.pvUci.slice(0, 6),
        ...(landsOnHiddenPos ? { counterLineGuarded: true } : {}),
        depth: afterRes.depth,
        ...(guardRepertoire
          ? {
              matchesRepertoire: null,
              repertoireGuarded: true,
            }
          : {
              matchesRepertoire: rep ? rep.uci === parsed.uci : null,
              repertoireMoveSan: rep?.san ?? null,
              beforeBestMoveSan: beforeBestSan,
              note: moveNote,
            }),
      },
    }
  }

  return {
    async execute(name: string, rawArgs: string | Record<string, unknown>, signal?: AbortSignal): Promise<string> {
      const args = parseArgsObject(rawArgs)
      const ctx = getContext()

      switch (name) {
        case 'inspect_position': {
          const fen = typeof args.fen === 'string' && args.fen.trim() ? args.fen.trim() : ctx.position.fen
          try {
            return JSON.stringify(buildInspectPayload(fen))
          } catch {
            return JSON.stringify({ ok: false, error: `Invalid FEN: ${fen}` })
          }
        }

        case 'evaluate_move': {
          const move = typeof args.move === 'string' ? args.move : ''
          const fen = typeof args.fen === 'string' && args.fen.trim() ? args.fen.trim() : ctx.position.fen
          if (!move.trim()) return JSON.stringify({ ok: false, error: 'Missing required "move" parameter.' })
          try {
            new Chess(fen)
          } catch {
            return JSON.stringify({ ok: false, error: `Invalid FEN: ${fen}` })
          }
          const depth = clampDepth(args.depth)
          const res = await evaluateSingleMove(fen, move, depth, ctx, undefined, signal)
          return JSON.stringify(res.ok ? res.payload : res)
        }

        case 'compare_moves': {
          const rawMoves = Array.isArray(args.moves)
            ? args.moves.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
            : []
          if (rawMoves.length < 2) {
            return JSON.stringify({ ok: false, error: 'Provide 2 to 4 candidate moves in "moves".' })
          }
          const fen = typeof args.fen === 'string' && args.fen.trim() ? args.fen.trim() : ctx.position.fen
          try {
            new Chess(fen)
          } catch {
            return JSON.stringify({ ok: false, error: `Invalid FEN: ${fen}` })
          }
          const depth = clampDepth(args.depth)
          const guardRepertoire = ctx.repertoire.answerHidden
          const beforeRes = await resolvePositionEval(fen, depth, !guardRepertoire, signal)
          const beforeCache = { ev: beforeRes.ev, bestSan: !guardRepertoire ? (beforeRes.pvSan[0] ?? null) : null }

          const candidates = rawMoves.slice(0, 4)
          const evaluated: Array<Extract<Awaited<ReturnType<typeof evaluateSingleMove>>, { ok: true }>> = []
          const rejected: Array<{ move: string; error: string }> = []
          const seenUci = new Set<string>()

          for (const candidate of candidates) {
            const res = await evaluateSingleMove(fen, candidate, depth, ctx, beforeCache, signal)
            if (!res.ok) {
              rejected.push({ move: candidate, error: res.error })
              continue
            }
            if (seenUci.has(res.payload.moveUci)) continue
            seenUci.add(res.payload.moveUci)
            evaluated.push(res)
          }

          evaluated.sort((a, b) => b.sortScore - a.sortScore)
          return JSON.stringify({
            ok: evaluated.length > 0,
            fen,
            evalBeforeFormatted: beforeCache.ev ? formatEval(beforeCache.ev) : null,
            ...(!guardRepertoire && beforeCache.bestSan ? { engineBestMoveSan: beforeCache.bestSan } : {}),
            rankedMoves: evaluated.map((entry, rank) => ({ rank: rank + 1, ...entry.payload })),
            ...(rejected.length > 0 ? { rejectedMoves: rejected } : {}),
          })
        }

        case 'compare_siblings': {
          const forkParent = findForkParent(band, tree, ctx)
          if (!forkParent || forkParent.children.length < 2) {
            return JSON.stringify({ ok: false, error: 'No sibling fork found at the current position.' })
          }

          const progress = deps.getProgress?.() ?? emptyProgress()
          const loc = resolveTreeLocation(tree, ctx.position.movesUci)
          const hiddenExpectedSan =
            ctx.repertoire.answerHidden && loc.expectedLearnerSan ? loc.expectedLearnerSan : null
          const hiddenAsked =
            ctx.repertoire.answerHidden && loc.expectedLearnerSan && loc.expectedLearnerUci
              ? { san: loc.expectedLearnerSan, to: loc.expectedLearnerUci.slice(2, 4) }
              : null

          const isReplyVisible = (node: TreeNode): boolean => {
            if (!ctx.repertoire.answerHidden) return true
            if (node.id === loc.nodeId && !loc.afterLearnerMove) return false
            const key = learnerMoveKey(band, node)
            const learned = key !== null && moveState(progress, key) !== 'new'
            if (!learned) return false
            if (
              hiddenExpectedSan &&
              node.learnerMove &&
              node.learnerMove.san.replace(/[+#]+$/, '') === hiddenExpectedSan.replace(/[+#]+$/, '')
            ) {
              return false
            }
            return true
          }

          const siblings = forkParent.children.map((id) => band.nodes[id])
          const queryA = typeof args.branchA === 'string' ? args.branchA : null
          const queryB = typeof args.branchB === 'string' ? args.branchB : null

          let nodeA = queryA ? matchSiblingNode(band, tree, forkParent, queryA) : null
          let nodeB = queryB ? matchSiblingNode(band, tree, forkParent, queryB) : null

          if (!nodeA) {
            nodeA = siblings.find((n) => n.id === loc.nodeId) ?? siblings[0]
          }
          if (!nodeB) {
            if (ctx.repertoire.fork) {
              nodeB = matchSiblingNode(band, tree, forkParent, ctx.repertoire.fork.earlierMove)
            }
            if (!nodeB || nodeB.id === nodeA.id) {
              nodeB =
                siblings.find(
                  (n) => n.id !== nodeA.id && n.learnerMove?.uci !== nodeA.learnerMove?.uci,
                ) ?? siblings.find((n) => n.id !== nodeA.id) ?? null
            }
          }

          const safeVariationTitle = (nodeId: string): string | null => {
            const title = positionName(tree, nodeId).title
            if (ctx.repertoire.answerHidden && hiddenAsked && givesAway(title, hiddenAsked)) {
              const parentId = band.nodes[nodeId]?.parentId
              const fallback = parentId && parentId !== 'root' ? positionName(tree, parentId).title : null
              return fallback && !givesAway(fallback, hiddenAsked) ? fallback : null
            }
            return title
          }

          const safeSibNodeId = (node: TreeNode): string =>
            ctx.repertoire.answerHidden ? redactTreeNodeId(band, node.id) : node.id

          if (!nodeA || !nodeB || nodeA.id === nodeB.id) {
            return JSON.stringify({
              ok: false,
              error: 'Could not identify two distinct sibling branches to compare.',
              availableSiblings: siblings.map((s) => ({
                nodeId: safeSibNodeId(s),
                moveLabel: moveLabel(forkParent.ply, s.opponentMove?.san ?? ''),
                name: safeVariationTitle(s.id),
              })),
            })
          }

          const describeSibling = (node: TreeNode) => {
            const visible = isReplyVisible(node)
            const opp = node.opponentMove!
            const oppKey = moveKey(forkParent.fen, opp.uci)
            const rawOppNote = noteForKey(notes, oppKey)
            const oppNote =
              ctx.repertoire.answerHidden && rawOppNote && hiddenAsked && givesAway(rawOppNote, hiddenAsked)
                ? null
                : rawOppNote
            const replyKey = learnerMoveKey(band, node)
            const rawReplyNote = visible && replyKey ? noteForKey(notes, replyKey) : null
            const replyNote =
              ctx.repertoire.answerHidden && rawReplyNote && hiddenAsked && givesAway(rawReplyNote, hiddenAsked)
                ? null
                : rawReplyNote

            return {
              nodeId: safeSibNodeId(node),
              opponentMoveLabel: moveLabel(forkParent.ply, opp.san),
              opponentMoveSan: opp.san,
              opponentMoveUci: opp.uci,
              variationName: safeVariationTitle(node.id),
              share: formatPercent(opp.share),
              opponentNote: oppNote,
              replyHidden: !visible,
              replySan: visible ? (node.learnerMove?.san ?? null) : null,
              replyUci: visible ? (node.learnerMove?.uci ?? null) : null,
              replyNote,
            }
          }

          const infoA = describeSibling(nodeA)
          const infoB = describeSibling(nodeB)

          // Cross-evaluate swapping replies when both replies are visible and distinct!
          let crossEvaluation: Record<string, unknown> | null = null
          if (
            !infoA.replyHidden &&
            !infoB.replyHidden &&
            nodeA.opponentMove &&
            nodeB.opponentMove &&
            nodeA.learnerMove &&
            nodeB.learnerMove &&
            nodeA.learnerMove.uci !== nodeB.learnerMove.uci
          ) {
            const crossCheck = async (targetBranch: TreeNode, swappedReply: { san: string; uci: string }) => {
              const oppFen = fenAfter(forkParent.fen, targetBranch.opponentMove!.uci)
              const taughtReply = targetBranch.learnerMove!
              const taughtFen = fenAfter(oppFen, taughtReply.uci)
              const taughtRes = await resolvePositionEval(taughtFen, DEFAULT_EVAL_DEPTH, true, signal)

              let swappedFen: string
              try {
                swappedFen = fenAfter(oppFen, swappedReply.uci)
              } catch {
                return {
                  opponentMove: moveLabel(forkParent.ply, targetBranch.opponentMove!.san),
                  taughtReplySan: taughtReply.san,
                  swappedReplySan: swappedReply.san,
                  swappedLegal: false,
                  reason: `${swappedReply.san} is illegal after ${targetBranch.opponentMove!.san}.`,
                }
              }

              const swappedRes = await resolvePositionEval(swappedFen, DEFAULT_EVAL_DEPTH, true, signal)
              const loss =
                taughtRes.ev && swappedRes.ev ? costOf(taughtRes.ev, swappedRes.ev, tree.learner) : null
              return {
                opponentMove: moveLabel(forkParent.ply, targetBranch.opponentMove!.san),
                taughtReplySan: taughtReply.san,
                taughtEvalFormatted: taughtRes.ev ? formatEval(taughtRes.ev) : null,
                taughtContinuationSan: taughtRes.pvSan.slice(0, 5),
                swappedReplySan: swappedReply.san,
                swappedLegal: true,
                swappedEvalFormatted: swappedRes.ev ? formatEval(swappedRes.ev) : null,
                swappedLossForLearner:
                  typeof loss === 'number' ? Math.round(loss) / 100 : loss,
                swappedRefutationSan: swappedRes.pvSan.slice(0, 6),
                swappedRefutationUci: swappedRes.pvUci.slice(0, 6),
              }
            }

            crossEvaluation = {
              ifPlayingBranchBReplyInBranchA: await crossCheck(nodeA, nodeB.learnerMove),
              ifPlayingBranchAReplyInBranchB: await crossCheck(nodeB, nodeA.learnerMove),
            }
          }

          return JSON.stringify({
            ok: true,
            forkPositionFen: forkParent.fen,
            forkPly: forkParent.ply,
            branchA: infoA,
            branchB: infoB,
            crossEvaluation,
            allSiblingsAtFork: siblings.map((s) => ({
              nodeId: safeSibNodeId(s),
              moveLabel: moveLabel(forkParent.ply, s.opponentMove?.san ?? ''),
              variationName: safeVariationTitle(s.id),
              share: formatPercent(s.opponentMove?.share ?? 0),
              replySan: isReplyVisible(s) ? (s.learnerMove?.san ?? null) : null,
            })),
          })
        }

        case 'get_chapter_overview': {
          const chapterTree = resolveChapterTreeForTools(deps, ctx)
          if (!chapterTree) {
            return JSON.stringify({ ok: false, error: 'No active chapter found for this opening.' })
          }
          const loc = resolveTreeLocation(tree, ctx.position.movesUci)
          const activeUnansweredNodeId =
            ctx.repertoire.answerHidden && loc.nodeId && !loc.afterLearnerMove ? loc.nodeId : null
          const hiddenAsked =
            ctx.repertoire.answerHidden && loc.expectedLearnerSan && loc.expectedLearnerUci
              ? { san: loc.expectedLearnerSan, to: loc.expectedLearnerUci.slice(2, 4) }
              : null
          const hideRootChildren =
            activeUnansweredNodeId !== null && chapterTree.root.chainIds.includes(activeUnansweredNodeId)

          return JSON.stringify({
            ok: true,
            opening: ctx.opening.name,
            chapter: {
              nodeId: ctx.repertoire.answerHidden
                ? redactTreeNodeId(band, chapterTree.chapter.nodeId)
                : chapterTree.chapter.nodeId,
              name: chapterTree.chapter.name,
              reply: chapterTree.chapter.reply,
              share: formatPercent(chapterTree.chapter.share),
              learned: chapterTree.root.doneCount,
              total: chapterTree.root.totalCount,
              scopedNodeId: chapterTree.scopedNode
                ? ctx.repertoire.answerHidden
                  ? redactTreeNodeId(band, chapterTree.scopedNode.nodeId)
                  : chapterTree.scopedNode.nodeId
                : null,
            },
            subBranches: hideRootChildren
              ? []
              : chapterTree.root.children.map((c) =>
                  summarizeChapterNode(
                    c,
                    band,
                    ctx.repertoire.answerHidden,
                    4,
                    activeUnansweredNodeId,
                    hiddenAsked,
                  ),
                ),
          })
        }

        case 'draw_board_marks': {
          const clear = typeof args.clear === 'boolean' ? args.clear : undefined
          const rawArrows = Array.isArray(args.arrows) ? args.arrows : []
          const rawSquares = Array.isArray(args.squares) ? args.squares : []

          const parsedArrows = parseBoardArrows(rawArrows)
          if (!parsedArrows.ok) return JSON.stringify({ ok: false, error: parsedArrows.error })
          const parsedSquares = parseBoardSquares(rawSquares)
          if (!parsedSquares.ok) return JSON.stringify({ ok: false, error: parsedSquares.error })

          // Anti-spoiler guard: never draw an arrow showing the hidden Practice repertoire answer while answerHidden is true.
          if (ctx.repertoire.answerHidden) {
            const hiddenRep = repertoireMoveAtFen(tree, band, ctx, ctx.position.fen)
            if (hiddenRep && hasHiddenAnswerArrow(parsedArrows.arrows, hiddenRep.uci)) {
              return JSON.stringify({
                ok: false,
                error:
                  'Cannot draw an arrow showing the hidden Practice repertoire answer while answerHidden is true. Highlight threats, weak squares, or piece roles instead.',
              })
            }
          }

          const truncated = parsedArrows.truncated || parsedSquares.truncated
          onDirective?.({
            type: 'marks',
            arrows: parsedArrows.arrows,
            squares: parsedSquares.squares,
            ...(clear !== undefined ? { clear } : {}),
          })
          return JSON.stringify({
            ok: true,
            arrowsDrawn: parsedArrows.arrows.length,
            squaresHighlighted: parsedSquares.squares.length,
            ...(clear !== undefined ? { cleared: clear } : {}),
            ...(truncated ? { truncatedToLimits: { maxArrows: MAX_ARROWS, maxSquares: MAX_SQUARES } } : {}),
          })
        }

        case 'demonstrate_line': {
          const rawMoves = Array.isArray(args.moves)
            ? args.moves.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
            : []
          if (rawMoves.length === 0) {
            return JSON.stringify({ ok: false, error: 'Provide at least one legal move in "moves".' })
          }
          const startFen =
            typeof args.startFen === 'string' && args.startFen.trim() ? args.startFen.trim() : ctx.position.fen
          const caption = typeof args.caption === 'string' ? args.caption.trim() : ''

          let currentFen: string
          try {
            new Chess(startFen)
            currentFen = startFen
          } catch {
            return JSON.stringify({ ok: false, error: `Invalid startFen: ${startFen}` })
          }

          const frames: DemoFrame[] = []
          const limitedMoves = rawMoves.slice(0, MAX_DEMO_MOVES)
          for (let i = 0; i < limitedMoves.length; i++) {
            const parsed = parseMoveOnFen(currentFen, limitedMoves[i])
            if (!parsed) {
              return JSON.stringify({
                ok: false,
                error: `Move #${i + 1} ("${limitedMoves[i]}") is illegal in this position.`,
                failedAtIndex: i,
                failedMove: limitedMoves[i],
                validPrefixSan: frames.map((f) => f.san),
                legalMovesAtFailure: new Chess(currentFen).moves(),
              })
            }
            frames.push({ uci: parsed.uci, san: parsed.san, fen: parsed.fenAfter })
            currentFen = parsed.fenAfter
          }

          // Anti-spoiler guard: never demonstrate the hidden Practice repertoire move while answerHidden is true.
          if (ctx.repertoire.answerHidden) {
            const hiddenPosKey = positionKey(ctx.position.fen)
            const hiddenRep = repertoireMoveAtFen(tree, band, ctx, ctx.position.fen)
            if (hiddenRep) {
              for (let i = 0; i < frames.length; i++) {
                const frameStartFen = i === 0 ? startFen : frames[i - 1].fen
                if (positionKey(frameStartFen) === hiddenPosKey && frames[i].uci === hiddenRep.uci) {
                  return JSON.stringify({
                    ok: false,
                    error:
                      'Cannot demonstrate the hidden Practice repertoire answer while answerHidden is true. Guide with ideas or demonstrate an alternative candidate line instead.',
                  })
                }
              }
            }
          }

          onDirective?.({
            type: 'demo',
            startFen,
            moves: frames,
            caption,
          })
          return JSON.stringify({
            ok: true,
            startFen,
            movesSan: frames.map((f) => f.san),
            plies: frames.length,
            caption,
          })
        }

        case 'teach_on_board': {
          const rawBeats = Array.isArray(args.beats) ? args.beats : []
          if (rawBeats.length === 0) {
            return JSON.stringify({ ok: false, error: 'Provide 1 to 6 beats in "beats".' })
          }
          const startFen =
            typeof args.startFen === 'string' && args.startFen.trim() ? args.startFen.trim() : ctx.position.fen

          try {
            new Chess(startFen)
          } catch {
            return JSON.stringify({ ok: false, error: `Invalid startFen: ${startFen}` })
          }

          const hiddenPosKey = ctx.repertoire.answerHidden ? positionKey(ctx.position.fen) : null
          const hiddenRep = ctx.repertoire.answerHidden ? repertoireMoveAtFen(tree, band, ctx, ctx.position.fen) : null

          const limitedBeats = rawBeats.slice(0, MAX_WHITEBOARD_BEATS)
          const validatedBeats: WhiteboardBeat[] = []
          let currentFen = startFen
          let truncatedMarks = false

          for (let bIdx = 0; bIdx < limitedBeats.length; bIdx++) {
            const rawBeat = limitedBeats[bIdx]
            if (typeof rawBeat !== 'object' || rawBeat === null || Array.isArray(rawBeat)) {
              return JSON.stringify({
                ok: false,
                error: `Beat #${bIdx + 1} must be an object with a spoken "say" field.`,
                failedAtBeat: bIdx,
              })
            }
            const beatRec = rawBeat as Record<string, unknown>
            const say = typeof beatRec.say === 'string' ? beatRec.say.trim() : ''
            if (!say) {
              return JSON.stringify({
                ok: false,
                error: `Beat #${bIdx + 1} requires a non-empty spoken "say" string.`,
                failedAtBeat: bIdx,
              })
            }
            if (hiddenRep !== null && mentionsHiddenMove(say, ctx.position.fen, hiddenRep)) {
              return JSON.stringify({
                ok: false,
                error:
                  'Cannot name the hidden Practice repertoire answer in beat narration while answerHidden is true. Guide with strategic ideas, threats, or target squares instead.',
                failedAtBeat: bIdx,
              })
            }

            const resetToStart = beatRec.resetToStart === true
            if (resetToStart) {
              currentFen = startFen
            }
            const beatStartFen = currentFen

            const rawArrows = Array.isArray(beatRec.arrows) ? beatRec.arrows : []
            const rawSquares = Array.isArray(beatRec.squares) ? beatRec.squares : []
            const parsedArrows = parseBoardArrows(rawArrows)
            if (!parsedArrows.ok) {
              return JSON.stringify({
                ok: false,
                error: `Beat #${bIdx + 1}: ${parsedArrows.error}`,
                failedAtBeat: bIdx,
              })
            }
            if (
              hiddenPosKey !== null &&
              hiddenRep !== null &&
              positionKey(beatStartFen) === hiddenPosKey &&
              hasHiddenAnswerArrow(parsedArrows.arrows, hiddenRep.uci)
            ) {
              return JSON.stringify({
                ok: false,
                error:
                  'Cannot draw an arrow showing the hidden Practice repertoire answer while answerHidden is true. Highlight threats, weak squares, or piece roles instead.',
                failedAtBeat: bIdx,
              })
            }
            const parsedSquares = parseBoardSquares(rawSquares)
            if (!parsedSquares.ok) {
              return JSON.stringify({
                ok: false,
                error: `Beat #${bIdx + 1}: ${parsedSquares.error}`,
                failedAtBeat: bIdx,
              })
            }
            if (parsedArrows.truncated || parsedSquares.truncated) {
              truncatedMarks = true
            }

            const rawMoves = Array.isArray(beatRec.moves)
              ? beatRec.moves.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
              : []
            const limitedMoves = rawMoves.slice(0, MAX_WHITEBOARD_MOVES_PER_BEAT)
            const beatMoves: DemoFrame[] = []

            for (let mIdx = 0; mIdx < limitedMoves.length; mIdx++) {
              const parsed = parseMoveOnFen(currentFen, limitedMoves[mIdx])
              if (!parsed) {
                return JSON.stringify({
                  ok: false,
                  error: `Beat #${bIdx + 1}, move #${mIdx + 1} ("${limitedMoves[mIdx]}") is illegal in this position.`,
                  failedAtBeat: bIdx,
                  failedAtMoveIndex: mIdx,
                  failedMove: limitedMoves[mIdx],
                  legalMovesAtFailure: new Chess(currentFen).moves(),
                })
              }
              if (
                hiddenPosKey !== null &&
                hiddenRep !== null &&
                positionKey(currentFen) === hiddenPosKey &&
                parsed.uci === hiddenRep.uci
              ) {
                return JSON.stringify({
                  ok: false,
                  error:
                    'Cannot play the hidden Practice repertoire answer on the whiteboard while answerHidden is true. Guide with ideas or demonstrate an alternative candidate line instead.',
                  failedAtBeat: bIdx,
                  failedAtMoveIndex: mIdx,
                })
              }
              beatMoves.push({ uci: parsed.uci, san: parsed.san, fen: parsed.fenAfter })
              currentFen = parsed.fenAfter
            }

            validatedBeats.push({
              say,
              startFen: beatStartFen,
              moves: beatMoves,
              arrows: parsedArrows.arrows,
              squares: parsedSquares.squares,
              resetToStart,
            })
          }

          onDirective?.({
            type: 'whiteboard',
            startFen,
            beats: validatedBeats,
          })

          const summary = validatedBeats
            .map(
              (b, i) =>
                `Beat ${i + 1}: ${b.say}${b.moves.length > 0 ? ` [${b.moves.map((m) => m.san).join(' ')}]` : ''}`,
            )
            .join(' | ')

          return JSON.stringify({
            ok: true,
            beatCount: validatedBeats.length,
            alreadyNarrated: true,
            narratedText: validatedBeats.map((b) => b.say).join(' '),
            summary,
            ...(rawBeats.length > MAX_WHITEBOARD_BEATS ? { truncatedToMaxBeats: MAX_WHITEBOARD_BEATS } : {}),
            ...(truncatedMarks ? { truncatedToLimits: { maxArrows: MAX_ARROWS, maxSquares: MAX_SQUARES } } : {}),
          })
        }

        case 'navigate_practice': {
          const action = args.action
          if (action !== 'scope_branch' && action !== 'clear_scope' && action !== 'jump_line') {
            return JSON.stringify({
              ok: false,
              error: 'Invalid action. Use "scope_branch", "clear_scope", or "jump_line".',
            })
          }
          if (action === 'clear_scope') {
            onDirective?.({ type: 'navigate', action: 'clear_scope' })
            return JSON.stringify({ ok: true, action: 'clear_scope' })
          }

          const rawId = typeof args.nodeId === 'string' ? args.nodeId.trim() : ''
          if (!rawId) {
            return JSON.stringify({ ok: false, error: `Action "${action}" requires a "nodeId".` })
          }
          const canonicalId = resolveTreeNodeId(band, rawId)
          if (!canonicalId || canonicalId === 'root') {
            return JSON.stringify({ ok: false, error: `Unknown nodeId "${rawId}" in ${tree.name}.` })
          }

          const chapterTree = resolveChapterTreeForTools(deps, ctx)
          if (chapterTree && !chapterContainsNode(chapterTree.root, canonicalId)) {
            return JSON.stringify({
              ok: false,
              error: `Node "${rawId}" is outside the active chapter "${chapterTree.chapter.name}".`,
            })
          }

          if (action === 'jump_line' && band.nodes[canonicalId].children.length > 0) {
            const loc = resolveTreeLocation(tree, ctx.position.movesUci)
            const isCurrentUnanswered =
              ctx.repertoire.answerHidden && loc.nodeId === canonicalId && !loc.afterLearnerMove
            const leaves = descendantLeafIds(band, canonicalId)
            return JSON.stringify({
              ok: false,
              error: `Node "${rawId}" is a branch, not a leaf line. Use "scope_branch" to practice the branch, or pick a leaf nodeId.`,
              ...(!isCurrentUnanswered
                ? {
                    descendantLeafIds: ctx.repertoire.answerHidden
                      ? leaves.map((l) => redactTreeNodeId(band, l))
                      : leaves,
                  }
                : {}),
            })
          }

          onDirective?.({ type: 'navigate', action, nodeId: canonicalId })
          return JSON.stringify({
            ok: true,
            action,
            nodeId: ctx.repertoire.answerHidden ? redactTreeNodeId(band, canonicalId) : canonicalId,
          })
        }

        default:
          return JSON.stringify({ ok: false, error: `Unknown tool "${name}".` })
      }
    },
  }
}
