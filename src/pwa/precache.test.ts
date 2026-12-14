import { describe, expect, it } from 'vitest'
import { precacheFiles } from './precache'
import type { BuiltChunk } from './precache'

// A build as `npm run build` lays it out (ui-ux 20's split): the entry and its vendor chunk, the study app with
// its shared chunks and React Flow's stylesheet, the landing's lower half, the lazy pages, Supabase, the gallery
// (three.js), each opening's data, the engine copied from public/, and the fonts in every subset.
const CHUNKS: BuiltChunk[] = [
  { file: 'assets/index-CHR9gCYg.js', src: 'index.html', isEntry: true, imports: ['assets/motion-33jcsGGE.js'], css: ['assets/index-g41OuqCJ.css'] },
  { file: 'assets/motion-33jcsGGE.js', src: null, isEntry: false, imports: [], css: [] },
  {
    file: 'assets/App-xxEptEQ2.js',
    src: 'src/App.tsx',
    isEntry: false,
    imports: ['assets/motion-33jcsGGE.js', 'assets/StudyBoard-COutSrCh.js', 'assets/MoveNote-BMPymuLW.js'],
    css: ['assets/App-DLioOiRN.css'],
  },
  { file: 'assets/StudyBoard-COutSrCh.js', src: null, isEntry: false, imports: ['assets/StreakChip-BPxCfTYN.js'], css: [] },
  { file: 'assets/StreakChip-BPxCfTYN.js', src: null, isEntry: false, imports: [], css: [] },
  { file: 'assets/MoveNote-BMPymuLW.js', src: null, isEntry: false, imports: [], css: [] },
  { file: 'assets/StoryBelowFold-BVStZf5m.js', src: 'src/landing/StoryBelowFold.tsx', isEntry: false, imports: ['assets/stats-Cupu2nbS.js'], css: [] },
  { file: 'assets/stats-Cupu2nbS.js', src: null, isEntry: false, imports: [], css: [] },
  { file: 'assets/Gallery-GQpGLnzd.js', src: 'src/gallery/Gallery.tsx', isEntry: false, imports: ['assets/stats-Cupu2nbS.js', 'assets/StreakChip-BPxCfTYN.js'], css: [] },
  { file: 'assets/GamesPage-Bcwcv53m.js', src: 'src/components/GamesPage.tsx', isEntry: false, imports: ['assets/synced-wocvGrLS.js'], css: [] },
  { file: 'assets/synced-wocvGrLS.js', src: null, isEntry: false, imports: [], css: [] },
  { file: 'assets/ProfilePage-BepIP-Ok.js', src: 'src/components/ProfilePage.tsx', isEntry: false, imports: [], css: [] },
  { file: 'assets/dist-Dwa9yvX6.js', src: 'node_modules/@supabase/supabase-js/dist/index.mjs', isEntry: false, imports: [], css: [] },
  { file: 'assets/italian.tree-DrD1y-EU.js', src: 'src/data/italian.tree.json', isEntry: false, imports: [], css: [] },
  { file: 'assets/italian.evals-Bm0DFOUm.js', src: 'src/data/italian.evals.json', isEntry: false, imports: [], css: [] },
  { file: 'assets/italian.notes-CdKK-rJl.js', src: 'src/data/italian.notes.json', isEntry: false, imports: [], css: [] },
  { file: 'assets/italian.masters-C16SAJ5s.js', src: 'src/data/italian.masters.json', isEntry: false, imports: [], css: [] },
]

const FILES = [
  'index.html',
  'favicon.svg',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable-512.png',
  'manifest.webmanifest',
  ...CHUNKS.map((c) => c.file),
  'assets/index-g41OuqCJ.css',
  'assets/App-DLioOiRN.css',
  'assets/inter-latin-wght-normal-Dx4kXJAl.woff2',
  'assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2',
  'assets/inter-cyrillic-wght-normal-DqGufNeO.woff2',
  'assets/inter-greek-wght-normal-CkhJZR-_.woff2',
  'assets/inter-vietnamese-wght-normal-CBcvBZtf.woff2',
  'assets/instrument-serif-latin-400-normal-DnYpCC2O.woff2',
  'assets/instrument-serif-latin-400-italic-DKMiL14s.woff2',
  'assets/instrument-serif-latin-ext-400-normal-C2je3j2s.woff2',
  'assets/instrument-serif-latin-400-normal-BVbkICAY.woff',
  'engine/stockfish-19-lite-single.js',
  'engine/stockfish-19-lite-single.wasm',
  'engine/Copying.txt',
]

describe('precacheFiles', () => {
  it('keeps the shell, the study app and the landing, and leaves the rest to be cached when used', () => {
    expect(precacheFiles(CHUNKS, FILES).sort()).toEqual(
      [
        // The shell: the page, its icons and manifest, the entry with its vendor chunk and stylesheet.
        'index.html',
        'favicon.svg',
        'apple-touch-icon.png',
        'icon-192.png',
        'icon-512.png',
        'icon-maskable-512.png',
        'manifest.webmanifest',
        'assets/index-CHR9gCYg.js',
        'assets/motion-33jcsGGE.js',
        'assets/index-g41OuqCJ.css',
        // The fonts' Latin faces (the other subsets load only for a name that needs them).
        'assets/inter-latin-wght-normal-Dx4kXJAl.woff2',
        'assets/instrument-serif-latin-400-normal-DnYpCC2O.woff2',
        'assets/instrument-serif-latin-400-italic-DKMiL14s.woff2',
        // The study app and everything it imports, so an update never leaves Practice uncached.
        'assets/App-xxEptEQ2.js',
        'assets/App-DLioOiRN.css',
        'assets/StudyBoard-COutSrCh.js',
        'assets/StreakChip-BPxCfTYN.js',
        'assets/MoveNote-BMPymuLW.js',
        // The landing's lower half: the installed app opens on the landing.
        'assets/StoryBelowFold-BVStZf5m.js',
        'assets/stats-Cupu2nbS.js',
      ].sort(),
    )
  })

  it('never takes the engine, the gallery, the account pages or an opening’s data', () => {
    const kept = precacheFiles(CHUNKS, FILES)
    expect(kept.filter((f) => f.startsWith('engine/'))).toEqual([])
    expect(kept.filter((f) => /Gallery|GamesPage|ProfilePage|synced|dist-|\.(tree|evals|notes|masters)-/.test(f))).toEqual([])
  })

  it('keeps only files the build has', () => {
    const noIcons = FILES.filter((f) => !f.endsWith('.png'))
    expect(precacheFiles(CHUNKS, noIcons).filter((f) => f.endsWith('.png'))).toEqual([])
  })
})
