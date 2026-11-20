"""Counts per opening from the committed data in src/data/: nodes, lines (leaves), nodes with your move,
mistakes, evals, notes and idea cues, plus the root's replies. Run from the repo root: python3 .vision/measure/trees.py"""
import json
import pathlib

data = pathlib.Path('src/data')
for tree_file in sorted(data.glob('*.tree.json')):
    oid = tree_file.name.split('.')[0]
    t = json.loads(tree_file.read_text())
    band = [b for b in t['bands'] if b['bandId'] == 'all'][0]
    nodes = band['nodes']
    leaves = [n for n in nodes.values() if not n['children']]
    yours = [n for n in nodes.values() if n.get('learnerMove')]
    mistakes = sum(len(n.get('mistakes') or []) for n in nodes.values())
    evals = len(json.loads((data / f'{oid}.evals.json').read_text())['evals'])
    note_file = json.loads((data / f'{oid}.notes.json').read_text())
    notes = len(note_file['notes'])
    cues = len(note_file.get('cues') or {})
    root = nodes['root']
    replies = [nodes[c]['opponentMove']['san'] for c in root['children']]
    print(f"{oid:14} learner={t['learner']:5} nodes={len(nodes):4} lines={len(leaves):4} yourMoves={len(yours):4} "
          f"mistakes={mistakes:3} evals={evals:4} notes={notes:4} cues={cues:4} rootGames={root['games']} "
          f"maxDepth={max(n['depth'] for n in nodes.values())} params={t['params']} rootReplies={replies}")
