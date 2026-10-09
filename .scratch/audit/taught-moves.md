# Audit of the taught moves (2026-10-09, Stockfish 19 depth 20)

Positions audited: 3114. The taught move is the engine's best move in 1571 (50%).
Where it differs: 1199 within 0.3 pawns, 343 between 0.3 and 1.0, 1 a pawn or more worse.

| Loss | Opening | Level | Position | Taught (eval) | Best (eval) | Games |
|---:|---|---|---|---|---|---:|
| 1.30 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d4 Bg4 Bd2 | Nc6 (+1.8) | Qf5 (+0.5) | 95,834 |
| 0.94 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O Be6 | e5 (+0.4) | Be2 (+1.3) | 7,897 |
| 0.94 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O Be6 | e5 (+0.4) | Be2 (+1.3) | 47,356 |
| 0.94 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O Be6 | e5 (+0.4) | Be2 (+1.3) | 33,933 |
| 0.93 | Queen's Gambit | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 h6 | Bh4 (-0.1) | Bxf6 (+0.8) | 303,322 |
| 0.93 | Queen's Gambit | 1400–1800 | d4 d5 c4 Nf6 Nc3 e6 Bg5 h6 | Bh4 (-0.1) | Bxf6 (+0.8) | 303,322 |
| 0.92 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Bc5 O-O | O-O (+1.0) | Nd4 (+0.1) | 199,920 |
| 0.91 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 h6 | Bxf6 (+0.3) | Bf4 (+1.2) | 61,625 |
| 0.90 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 d6 d4 Bg4 | dxe5 (+0.4) | h3 (+1.3) | 259,872 |
| 0.90 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 Qf6 | Be3 (-0.6) | Qf3 (+0.3) | 199,950 |
| 0.90 | Scandinavian Defense | 1400–1800 | e4 d5 Nf3 dxe4 Ng5 Nf6 d3 Bg4 Qd2 | h6 (-0.6) | exd3 (-1.5) | 13,591 |
| 0.89 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 c3 e6 d4 cxd4 cxd4 d5 Nc3 | Bb4 (+1.0) | dxe4 (+0.1) | 11,290 |
| 0.89 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 c3 e6 d4 cxd4 cxd4 d5 Nc3 | Bb4 (+1.0) | dxe4 (+0.1) | 51,363 |
| 0.89 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nf3 Bg4 Nc3 | Qa5 (+1.1) | Qe6+ (+0.2) | 318,724 |
| 0.89 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nf3 Bg4 Nc3 | Qa5 (+1.1) | Qe6+ (+0.2) | 169,457 |
| 0.88 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 Nc3 Bf5 | Nf3 (+0.6) | Qb3 (+1.5) | 432,900 |
| 0.88 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 Nc3 Bf5 | Nf3 (+0.6) | Qb3 (+1.5) | 1,746,821 |
| 0.88 | Queen's Gambit | 1800+ | d4 d5 c4 c6 Nc3 Bf5 | Nf3 (+0.6) | Qb3 (+1.5) | 966,926 |
| 0.87 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Nf6 Bc4 Bg4 h3 | Bh5 (+1.5) | Qh5 (+0.7) | 115,363 |
| 0.85 | King's Pawn Game | 1400–1800 | e4 e5 d4 exd4 Nf3 | d6 (+0.7) | Bb4+ (-0.1) | 3,559,517 |
| 0.83 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Be7 O-O Nf6 Re1 O-O | c3 (-0.6) | d4 (+0.3) | 276,808 |
| 0.83 | Queen's Gambit | Under 1400 | d4 d5 c4 dxc4 e4 Nc6 Nf3 b5 | Nc3 (+0.7) | a4 (+1.5) | 40,419 |
| 0.83 | French Defense | 1800+ | e4 e6 Nf3 d5 e5 c5 Bb5+ | Nc6 (+0.4) | Bd7 (-0.4) | 242,262 |
| 0.81 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 Nc3 Nf6 Nf3 Bf5 | Bg5 (+0.1) | cxd5 (+0.9) | 977,285 |
| 0.81 | Queen's Gambit | 1800+ | d4 d5 c4 c6 Nc3 Nf6 Nf3 Bf5 | Bg5 (+0.1) | cxd5 (+0.9) | 1,739,116 |
| 0.81 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 Qg4 | g6 (+0.8) | O-O (0.0) | 73,063 |
| 0.80 | King's Pawn Game | 1800+ | e4 e5 d4 | Nc6 (+0.7) | exd4 (-0.1) | 15,670,347 |
| 0.80 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 c3 d5 exd5 Qxd5 d4 Bg4 Be2 e6 c4 | Qh5 (+0.3) | Qf5 (-0.5) | 8,717 |
| 0.79 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 | Nxf7 (+0.5) | Bxf7+ (+1.2) | 1,213,327 |
| 0.79 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 | Nxf7 (+0.5) | Bxf7+ (+1.2) | 1,381,670 |
| 0.78 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Nc3 a6 Bc4 | b5 (+0.2) | Nxe4 (-0.6) | 122,988 |
| 0.78 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 a6 Bc4 | b5 (+0.2) | Nxe4 (-0.6) | 122,988 |
| 0.77 | French Defense | Under 1400 | e4 e6 Bc4 d5 exd5 exd5 Bb3 Nf6 Qf3 | c6 (-0.5) | a5 (-1.2) | 61,213 |
| 0.77 | French Defense | 1400–1800 | e4 e6 Bc4 d5 exd5 exd5 Bb3 Nf6 Qf3 | c6 (-0.5) | a5 (-1.2) | 91,744 |
| 0.76 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ Bd7 | Bxd7+ (-0.5) | Qe2 (+0.3) | 248,260 |
| 0.76 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ Bd7 | Bxd7+ (-0.5) | Qe2 (+0.3) | 567,443 |
| 0.76 | Queen's Gambit | Under 1400 | d4 d5 c4 dxc4 e4 Nf6 Nc3 e5 | d5 (-0.9) | Nf3 (-0.2) | 108,220 |
| 0.76 | Queen's Gambit | 1400–1800 | d4 d5 c4 dxc4 Nc3 Nf6 e4 e5 | d5 (-0.9) | Nf3 (-0.2) | 242,206 |
| 0.75 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Bc5 | Bxc6 (-0.2) | c3 (+0.6) | 3,836,322 |
| 0.75 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 | d6 (+0.8) | Nd4 (0.0) | 4,812,592 |
| 0.75 | King's Pawn Game | 1400–1800 | e4 e5 Nc3 Nc6 Nf3 Nf6 Bb5 | d6 (+0.8) | Nd4 (0.0) | 4,812,592 |
| 0.75 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 d4 Nc6 Nf3 Bg4 c4 | Qe4+ (+0.5) | Qf5 (-0.2) | 11,489 |
| 0.74 | Queen's Gambit | 1800+ | d4 d5 c4 dxc4 Nc3 e5 | d5 (-0.6) | e3 (+0.2) | 527,284 |
| 0.74 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 c3 | b5 (+0.4) | Nxe4 (-0.4) | 166,540 |
| 0.74 | Scandinavian Defense | Under 1400 | e4 d5 Nf3 dxe4 Ng5 | Nf6 (-0.2) | e5 (-1.0) | 3,268,179 |
| 0.74 | Scandinavian Defense | 1400–1800 | e4 d5 Nf3 dxe4 Ng5 | Nf6 (-0.2) | e5 (-1.0) | 5,765,526 |
| 0.74 | Scandinavian Defense | 1800+ | e4 d5 Nf3 dxe4 Ng5 | Nf6 (-0.2) | e5 (-1.0) | 3,874,378 |
| 0.73 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 Nxd4 | Bc5 (+0.1) | Nxe4 (-0.6) | 209,269 |
| 0.72 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Bb6 Nc3 Nge7 | Bc4 (+0.3) | Qd2 (+1.1) | 30,860 |
| 0.72 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Bb6 Nc3 d6 | Bc4 (+0.1) | Qd2 (+0.8) | 27,321 |
| 0.72 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 O-O d5 e5 | e6 (+1.0) | Bg4 (+0.2) | 45,549 |
| 0.72 | Sicilian Defense | 1800+ | e4 c5 d4 cxd4 c3 dxc3 Bc4 | e6 (-0.3) | cxb2 (-1.0) | 539,313 |
| 0.71 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 Nf6 e5 Ng8 | Bc4 (+1.9) | Nc3 (+2.6) | 214,146 |
| 0.71 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 Nf6 e5 Ng8 | Bc4 (+1.9) | Nc3 (+2.6) | 184,862 |
| 0.70 | London System | Under 1400 | d4 d5 Bf4 Bf5 e3 e6 Nf3 c5 | c3 (0.0) | Bb5+ (+0.7) | 72,707 |
| 0.70 | London System | 1400–1800 | d4 d5 Bf4 Bf5 e3 e6 Nf3 c5 | c3 (0.0) | Bb5+ (+0.7) | 184,582 |
| 0.70 | London System | 1800+ | d4 d5 Bf4 Bf5 e3 e6 Nf3 c5 | c3 (0.0) | Bb5+ (+0.7) | 112,042 |
| 0.69 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Bc5 Bxc6 dxc6 | Nxe5 (-0.8) | Qe2 (-0.2) | 1,013,709 |
| 0.69 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Be6 | Bc4 (+0.7) | f4 (+1.4) | 140,101 |
| 0.69 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Be6 | Bc4 (+0.7) | f4 (+1.4) | 378,086 |
| 0.69 | Queen's Gambit | 1800+ | d4 d5 c4 dxc4 Nc3 a6 | a4 (-0.6) | e3 (+0.1) | 342,700 |
| 0.69 | French Defense | Under 1400 | e4 e6 Nf3 d5 e5 c5 d4 Nc6 Nc3 | Qb6 (+0.1) | cxd4 (-0.5) | 107,239 |
| 0.69 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 Nf3 Nc6 Nc3 | Qb6 (+0.1) | cxd4 (-0.5) | 107,239 |
| 0.68 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nc6 c4 | Qh5 (+0.6) | Qd7 (-0.1) | 37,267 |
| 0.67 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 Nf3 | Nc6 (+0.2) | Nxe4 (-0.5) | 5,760,005 |
| 0.67 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 Nf3 | Nc6 (+0.2) | Nxe4 (-0.5) | 5,383,649 |
| 0.67 | King's Pawn Game | 1800+ | e4 e5 Bc4 Nf6 Nf3 | Nc6 (+0.2) | Nxe4 (-0.5) | 1,378,309 |
| 0.66 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Bxc6 bxc6 | Nxe5 (-0.3) | O-O (+0.3) | 1,076,444 |
| 0.66 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 | Nxe5 (-0.6) | O-O (0.0) | 3,166,937 |
| 0.66 | King's Pawn Game | 1800+ | e4 e5 Bc4 Nf6 d3 Bc5 Ne2 | O-O (-0.1) | Ng4 (-0.7) | 78,167 |
| 0.66 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 c4 | d5 (+0.7) | d6 (+0.1) | 57,496 |
| 0.65 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4 exd4 d3 Nf6 | Bg5 (+0.5) | O-O (+1.2) | 120,664 |
| 0.65 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb3 Nf6 f3 | Bb4+ (0.0) | d5 (-0.7) | 35,095 |
| 0.65 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nc6 h3 | Bh5 (+0.8) | Bxf3 (+0.1) | 59,077 |
| 0.65 | Dutch Defense | Under 1400 | d4 f5 Nc3 Nf6 Bg5 | e6 (+1.0) | d5 (+0.3) | 45,940 |
| 0.65 | Dutch Defense | 1400–1800 | d4 f5 Nc3 Nf6 Bg5 | e6 (+1.0) | d5 (+0.3) | 170,578 |
| 0.64 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 | Ng5 (-0.4) | c3 (+0.2) | 2,904,714 |
| 0.64 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 h6 | Bh4 (+0.5) | Bf4 (+1.2) | 50,405 |
| 0.63 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 h6 | d4 (+0.9) | b4 (+1.5) | 720,100 |
| 0.63 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Bxc6 bxc6 Nxe5 Bd6 | Nf3 (0.0) | d4 (+0.6) | 42,983 |
| 0.63 | King's Pawn Game | 1800+ | e4 e5 Nc3 Nc6 Bc4 Nf6 a3 | Bc5 (0.0) | Nxe4 (-0.6) | 160,111 |
| 0.63 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bc4 e6 O-O d5 exd5 exd5 Bb5 | Bd7 (+0.7) | Bd6 (+0.1) | 97,350 |
| 0.63 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Nc3 e6 Bb5 | a6 (+0.7) | Nd4 (+0.1) | 315,123 |
| 0.63 | Sicilian Defense | Under 1400 | e4 c5 Nc3 Nc6 Nf3 e6 Bb5 | a6 (+0.7) | Nd4 (+0.1) | 315,123 |
| 0.63 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Nc3 e6 Bb5 | a6 (+0.7) | Nd4 (+0.1) | 785,483 |
| 0.63 | Sicilian Defense | 1400–1800 | e4 c5 Nc3 Nc6 Nf3 e6 Bb5 | a6 (+0.7) | Nd4 (+0.1) | 785,483 |
| 0.63 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Nc3 e6 Bb5 | a6 (+0.7) | Nd4 (+0.1) | 577,894 |
| 0.63 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 | Bg6 (+1.1) | Bg4 (+0.5) | 61,670 |
| 0.63 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 | Bg6 (+1.1) | Bg4 (+0.5) | 359,822 |
| 0.63 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Bc4 Nf6 Ne2 | Bg4 (+1.1) | Bf5 (+0.4) | 54,963 |
| 0.63 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 g3 Bb4 Bg2 O-O e3 | d6 (+0.4) | Bxc3+ (-0.2) | 5,884 |
| 0.62 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Ne4 | Bd3 (+0.1) | Nd2 (+0.7) | 29,652 |
| 0.61 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Bxc6 dxc6 | Nxe5 (-0.7) | d3 (-0.1) | 2,064,804 |
| 0.60 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4 Ng4 Qxe4+ Ne3 Nf6 | O-O (-0.9) | d3 (-0.3) | 8,200 |
| 0.60 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Bd3 | Nf6 (+0.8) | Qh4 (+0.2) | 62,164 |
| 0.60 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 d6 O-O | exd4 (+0.3) | Bg4 (-0.3) | 42,230 |
| 0.60 | Scandinavian Defense | Under 1400 | e4 d5 Nc3 d4 Nce2 e5 Ng3 | Nf6 (+0.1) | Be6 (-0.5) | 44,775 |
| 0.60 | Scandinavian Defense | Under 1400 | e4 d5 Nc3 d4 Nce2 e5 f4 | f6 (0.0) | Nc6 (-0.6) | 35,156 |
| 0.59 | French Defense | Under 1400 | e4 e6 Nf3 d5 e5 c5 d4 Nc6 Be3 | Qb6 (-0.1) | cxd4 (-0.6) | 197,427 |
| 0.59 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 Nf3 Nc6 Be3 | Qb6 (-0.1) | cxd4 (-0.6) | 197,427 |
| 0.59 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 Nf3 Nc6 Be3 | Qb6 (-0.1) | cxd4 (-0.6) | 360,228 |
| 0.59 | French Defense | 1400–1800 | e4 e6 Nf3 d5 e5 c5 d4 Nc6 Be3 | Qb6 (-0.1) | cxd4 (-0.6) | 360,228 |
| 0.58 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 c3 e6 d4 cxd4 cxd4 d5 Bb5 | Bd7 (+0.2) | dxe4 (-0.3) | 5,930 |
| 0.58 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Nc3 | Nf6 (+0.7) | e5 (+0.1) | 47,013 |
| 0.58 | Queen's Pawn Game | Under 1400 | d4 d5 Nc3 Nf6 Bg5 | e6 (+0.4) | h6 (-0.2) | 1,337,106 |
| 0.58 | Queen's Pawn Game | 1400–1800 | d4 d5 Nc3 Nf6 Bg5 | e6 (+0.4) | h6 (-0.2) | 1,589,092 |
| 0.57 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 Nxe5 Nf6 | d3 (+1.4) | O-O (+2.0) | 117,872 |
| 0.57 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 Nc3 Nf6 Nf3 Bg4 | e3 (+0.3) | Ne5 (+0.9) | 222,506 |
| 0.57 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 Nc3 Nf6 Nf3 Bg4 | e3 (+0.3) | Ne5 (+0.9) | 941,680 |
| 0.56 | Queen's Gambit | Under 1400 | d4 d5 c4 dxc4 e4 b5 | Nc3 (-0.1) | a4 (+0.4) | 1,013,363 |
| 0.56 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 Nc3 | Nf6 (+0.2) | c5 (-0.3) | 420,031 |
| 0.56 | King's Pawn Game | 1800+ | e4 e5 f4 exf4 Nf3 g5 Bc4 g4 O-O gxf3 Qxf3 Qf6 d3 | Bh6 (-0.6) | Nc6 (-1.1) | 35,140 |
| 0.56 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 c3 e6 d4 cxd4 cxd4 d5 e5 | Bb4+ (+0.9) | Nge7 (+0.4) | 60,866 |
| 0.56 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 c3 e6 d4 cxd4 cxd4 d5 e5 | Bb4+ (+0.9) | Nge7 (+0.4) | 384,774 |
| 0.56 | Sicilian Defense | 1800+ | e4 c5 Nc3 Nc6 f4 g6 Bb5 | Bg7 (+0.4) | Nd4 (-0.2) | 61,076 |
| 0.56 | Scandinavian Defense | Under 1400 | e4 d5 Nc3 d4 Nce2 e5 Nf3 | Nc6 (-0.2) | f6 (-0.7) | 141,114 |
| 0.56 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nf6 h3 | Bh5 (+1.1) | Bxf3 (+0.5) | 53,404 |
| 0.56 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 c3 | Nf6 (+0.2) | e5 (-0.4) | 717,073 |
| 0.55 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Be7 O-O Nf6 Re1 d6 | h3 (-0.1) | Bb3 (+0.4) | 119,647 |
| 0.55 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 Nc3 Nf6 Bg5 | e6 (+0.4) | Ne4 (-0.2) | 954,205 |
| 0.55 | Queen's Pawn Game | Under 1400 | d4 d5 Nc3 Nf6 Nf3 Nc6 Bg5 | e6 (+0.4) | Ne4 (-0.2) | 954,205 |
| 0.54 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 | Nxe5 (+0.1) | d4 (+0.6) | 1,566,725 |
| 0.54 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 g3 | O-O (+0.4) | h5 (-0.2) | 40,940 |
| 0.54 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng3 Bg4 Nf3 | e6 (+0.2) | Bxf3 (-0.3) | 106,276 |
| 0.54 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng3 Bg4 f3 | Bh5 (+0.5) | Bd7 (0.0) | 64,579 |
| 0.54 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 f4 Nc6 Nf3 | Bg4 (+0.3) | e6 (-0.3) | 115,226 |
| 0.53 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 O-O | d6 (+0.2) | Nxe4 (-0.3) | 444,642 |
| 0.53 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 c3 | d6 (+0.2) | Nxe4 (-0.3) | 1,199,814 |
| 0.53 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 O-O | d6 (+0.2) | Nxe4 (-0.3) | 342,522 |
| 0.53 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 c3 | d6 (+0.2) | Nxe4 (-0.3) | 1,037,427 |
| 0.52 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 Nc3 Nf6 Nf3 Bf5 | e3 (+0.3) | cxd5 (+0.9) | 222,236 |
| 0.52 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 d4 exd4 Nxd4 Bd7 Nxc6 | Bxc6 (+0.9) | bxc6 (+0.4) | 545,152 |
| 0.52 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d4 Bg4 Be2 Nc6 Bd2 | O-O-O (+0.6) | Qf5 (+0.1) | 35,399 |
| 0.51 | Sicilian Defense | 1800+ | e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 e6 Bc4 a6 a4 | Nge7 (-0.2) | Bc5 (-0.7) | 46,470 |
| 0.51 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 h4 h6 Qh5 | g6 (+0.6) | a6 (+0.1) | 20,492 |
| 0.51 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 exd5 cxd5 Nc3 Nf6 Bg5 | e6 (+0.3) | Nc6 (-0.2) | 136,871 |
| 0.51 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 exd5 cxd5 Nc3 Nf6 Bg5 | e6 (+0.3) | Nc6 (-0.2) | 295,821 |
| 0.51 | Caro-Kann Defense | 1400–1800 | e4 c6 Nc3 d5 exd5 cxd5 d4 Nf6 Bg5 | e6 (+0.3) | Nc6 (-0.2) | 295,821 |
| 0.51 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Nf6 Bd2 Bg4 Be2 | e6 (+0.9) | Nbd7 (+0.4) | 120,565 |
| 0.50 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 Nc3 d6 | Bg5 (+0.2) | Bd3 (+0.7) | 31,544 |
| 0.50 | Queen's Gambit | Under 1400 | d4 d5 c4 dxc4 e4 Nf6 | Nc3 (-0.1) | e5 (+0.4) | 964,010 |
| 0.50 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 d3 | d5 (+0.8) | d6 (+0.3) | 31,247 |
| 0.50 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nf3 Nf6 Bg5 | Be7 (+0.3) | Qa5+ (-0.2) | 48,941 |
| 0.50 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 d3 | d5 (+0.8) | d6 (+0.3) | 112,466 |
| 0.50 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nf3 Nf6 Bg5 | Be7 (+0.3) | Qa5+ (-0.2) | 28,210 |
| 0.50 | French Defense | 1800+ | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Bd7 Be2 | cxd4 (+0.6) | Nh6 (+0.1) | 62,318 |
| 0.50 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Nf6 Bd2 Bg4 h3 | Bh5 (+1.7) | Bxf3 (+1.2) | 40,985 |
| 0.50 | Queen's Pawn Game | Under 1400 | d4 d5 Nc3 Nf6 f3 | Nc6 (-0.1) | e6 (-0.6) | 776,892 |
| 0.49 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 d6 | Bxc6+ (+0.2) | d4 (+0.7) | 6,465,528 |
| 0.49 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Bc5 Bxc6 dxc6 Nxe5 Qf6 | Nf3 (+1.4) | d4 (+1.9) | 97,993 |
| 0.49 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 | Bxc6+ (+0.2) | d4 (+0.7) | 14,551,016 |
| 0.48 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 Nxc6 | Qf3 (0.0) | d3 (+0.5) | 158,610 |
| 0.48 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 Qf6 | Qxf6 (+0.1) | Qc4 (+0.6) | 487,720 |
| 0.48 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 c5 | Qd1 (+1.3) | Qe3 (+1.8) | 374,376 |
| 0.48 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 | d6 (+0.7) | Nf6 (+0.2) | 55,165,095 |
| 0.48 | French Defense | Under 1400 | e4 e6 Nf3 d5 Nc3 | dxe4 (+0.5) | d4 (0.0) | 1,174,507 |
| 0.48 | French Defense | Under 1400 | e4 e6 Nc3 d5 Nf3 | dxe4 (+0.5) | d4 (0.0) | 355,120 |
| 0.48 | French Defense | 1400–1800 | e4 e6 Nf3 d5 Nc3 | dxe4 (+0.5) | d4 (0.0) | 1,200,158 |
| 0.48 | French Defense | 1400–1800 | e4 e6 Nc3 d5 Nf3 | dxe4 (+0.5) | d4 (0.0) | 389,510 |
| 0.48 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 Bd3 Nc6 f4 | Ne4 (+0.3) | Bg4 (-0.2) | 213,530 |
| 0.47 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 Nge7 O-O a6 | Ba4 (+0.3) | Bc4 (+0.8) | 758,573 |
| 0.47 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 Nc3 Nf6 Nf3 dxc4 | e4 (0.0) | a4 (+0.5) | 72,228 |
| 0.47 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 Nc3 Nf6 Nf3 dxc4 | e4 (0.0) | a4 (+0.5) | 280,462 |
| 0.47 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 O-O | Be7 (+0.7) | a6 (+0.2) | 343,165 |
| 0.47 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 Nf3 e6 O-O | Be7 (+0.7) | a6 (+0.2) | 343,165 |
| 0.47 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 e3 e6 Nf3 b6 Nc3 | Bb7 (+0.4) | Bb4 (-0.1) | 2,498 |
| 0.47 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 Nf3 e6 e3 b6 Nc3 | Bb7 (+0.4) | Bb4 (-0.1) | 2,498 |
| 0.46 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 Nc3 Bb7 | Bg5 (+0.4) | Bd3 (+0.9) | 27,260 |
| 0.46 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 O-O | Bc5 (+0.2) | Nxe4 (-0.3) | 2,199,774 |
| 0.46 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 Nf3 Nc6 O-O | Bc5 (+0.2) | Nxe4 (-0.3) | 2,199,774 |
| 0.46 | King's Pawn Game | Under 1400 | e4 e5 Nc3 Nf6 f4 | d6 (+0.3) | d5 (-0.2) | 2,539,532 |
| 0.46 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 Nf3 Nc6 O-O | Bc5 (+0.2) | Nxe4 (-0.3) | 3,437,499 |
| 0.46 | Sicilian Defense | Under 1400 | e4 c5 d4 cxd4 Qxd4 Nc6 Qd3 | e5 (+0.5) | g6 (0.0) | 280,840 |
| 0.46 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 Nf3 Nc6 Bb5 | Bg4 (+0.5) | e6 (0.0) | 265,202 |
| 0.46 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 e3 Bb4 Bd3 | O-O (+0.7) | Bxc3+ (+0.3) | 14,031 |
| 0.46 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 e3 Bb4 Bd3 | O-O (+0.7) | Bxc3+ (+0.3) | 27,821 |
| 0.45 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bc4 e6 d3 d5 exd5 exd5 Bb5 | Bd7 (+0.1) | Bd6 (-0.4) | 118,494 |
| 0.45 | Dutch Defense | Under 1400 | d4 f5 Nf3 Nf6 Nc3 e6 Bg5 | Be7 (+0.7) | d5 (+0.2) | 24,266 |
| 0.45 | Dutch Defense | Under 1400 | d4 f5 Nc3 Nf6 Nf3 e6 Bg5 | Be7 (+0.7) | d5 (+0.2) | 24,266 |
| 0.45 | Dutch Defense | 1400–1800 | d4 f5 Nc3 Nf6 Bg5 e6 Nf3 | Be7 (+0.7) | d5 (+0.2) | 14,302 |
| 0.45 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 Bg5 e6 Nc3 | Be7 (+0.7) | d5 (+0.2) | 24,492 |
| 0.44 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 d6 | d3 (+0.1) | c3 (+0.6) | 5,866,290 |
| 0.44 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 d6 | d3 (+0.1) | c3 (+0.6) | 7,854,377 |
| 0.44 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 O-O Nf6 | d3 (-0.1) | Re1 (+0.3) | 270,773 |
| 0.44 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 Bc5 | O-O (+0.3) | c3 (+0.8) | 441,934 |
| 0.44 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 Bc5 | O-O (+0.3) | c3 (+0.8) | 329,742 |
| 0.44 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 d6 dxe5 | dxe5 (0.0) | Bg4 (-0.5) | 18,888 |
| 0.44 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 c4 a6 N5a3 | Nf6 (+0.5) | f5 (+0.1) | 103,297 |
| 0.44 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Bd2 Qc7 Nf3 Nf6 Bc4 | Bg4 (+1.5) | e6 (+1.0) | 70,873 |
| 0.43 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Be7 O-O Nf6 | Re1 (-0.1) | d4 (+0.4) | 806,696 |
| 0.43 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Nf6 Nf3 Bf5 | Bd3 (+0.2) | Bb5 (+0.6) | 1,069,649 |
| 0.43 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 Nf6 | Bd3 (+0.2) | Bb5 (+0.6) | 423,808 |
| 0.43 | London System | Under 1400 | d4 d5 Bf4 Nf6 e3 Nc6 Nf3 Bf5 | Bd3 (+0.2) | Bb5 (+0.6) | 1,069,649 |
| 0.43 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 Bf5 Nf3 Nc6 | Bd3 (+0.2) | Bb5 (+0.6) | 304,693 |
| 0.43 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Nf6 Nf3 Bf5 | Bd3 (+0.2) | Bb5 (+0.6) | 1,024,892 |
| 0.43 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 Nf6 | Bd3 (+0.2) | Bb5 (+0.6) | 537,837 |
| 0.43 | Queen's Gambit | Under 1400 | d4 d5 c4 Nf6 | Nc3 (+0.2) | cxd5 (+0.7) | 7,141,709 |
| 0.43 | Queen's Gambit | 1400–1800 | d4 d5 c4 Nf6 | Nc3 (+0.2) | cxd5 (+0.7) | 14,250,983 |
| 0.43 | Queen's Gambit | 1800+ | d4 d5 c4 Nf6 | Nc3 (+0.2) | cxd5 (+0.7) | 8,150,007 |
| 0.43 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 e5 Bg4 d4 e6 h3 | Bh5 (+0.2) | Bxf3 (-0.2) | 469,513 |
| 0.42 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 d6 Nc3 Be7 | Be3 (+0.4) | Bb5 (+0.8) | 67,488 |
| 0.42 | Scandinavian Defense | Under 1400 | e4 d5 e5 d4 d3 Nc6 f4 | f6 (0.0) | e6 (-0.5) | 74,819 |
| 0.41 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Bb6 | Nc3 (+0.4) | Nf5 (+0.8) | 336,527 |
| 0.41 | Queen's Gambit | Under 1400 | d4 d5 c4 e6 Nc3 c6 | Nf3 (+0.2) | e4 (+0.6) | 313,788 |
| 0.41 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 Nc3 e6 | Nf3 (+0.2) | e4 (+0.6) | 453,449 |
| 0.41 | Queen's Gambit | 1400–1800 | d4 d5 c4 e6 Nc3 c6 | Nf3 (+0.2) | e4 (+0.6) | 1,505,282 |
| 0.41 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 Nc3 e6 | Nf3 (+0.2) | e4 (+0.6) | 1,903,454 |
| 0.41 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 c6 | Nf3 (+0.2) | e4 (+0.6) | 3,086,512 |
| 0.41 | Queen's Gambit | 1800+ | d4 d5 c4 c6 Nc3 e6 | Nf3 (+0.2) | e4 (+0.6) | 2,511,504 |
| 0.41 | Sicilian Defense | Under 1400 | e4 c5 Nc3 Nc6 Bb5 | a6 (+0.5) | Nd4 (+0.1) | 303,020 |
| 0.41 | Sicilian Defense | 1400–1800 | e4 c5 Nc3 Nc6 Bb5 | a6 (+0.5) | Nd4 (+0.1) | 850,206 |
| 0.41 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 c3 d5 exd5 Qxd5 Be2 | Nf6 (+0.3) | e5 (-0.1) | 161,205 |
| 0.41 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 | cxd4 (+0.7) | Nh6 (+0.2) | 421,264 |
| 0.41 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 e3 e6 c4 | Be7 (+0.7) | Bb4+ (+0.2) | 42,641 |
| 0.40 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 c5 Qe5+ Ne7 | Qxc5 (+2.5) | Na3 (+2.9) | 88,060 |
| 0.40 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 c5 Qe5+ Ne7 | Qxc5 (+2.5) | Na3 (+2.9) | 93,653 |
| 0.40 | King's Pawn Game | 1400–1800 | e4 e5 f4 d5 exd5 | e4 (+0.3) | exf4 (-0.1) | 1,892,938 |
| 0.40 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bb5 | a6 (+0.7) | g6 (+0.3) | 1,990,544 |
| 0.40 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nf5 | d6 (+0.4) | Nf6 (0.0) | 285,887 |
| 0.40 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bb5 | a6 (+0.7) | g6 (+0.3) | 6,675,376 |
| 0.40 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 O-O d5 d3 | Bg4 (+0.9) | e6 (+0.5) | 26,390 |
| 0.40 | Scandinavian Defense | Under 1400 | e4 d5 e5 d4 f4 | c5 (+0.1) | Nc6 (-0.3) | 452,488 |
| 0.40 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d4 Bg4 Be2 Nc6 h3 | Bh5 (+0.9) | Bxf3 (+0.5) | 23,844 |
| 0.40 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 d4 Nc6 Nf3 Bg4 Be2 O-O-O c4 | Qh5 (+0.5) | Qf5 (+0.1) | 106,202 |
| 0.39 | French Defense | Under 1400 | e4 e6 e5 | d5 (+0.2) | c5 (-0.2) | 3,575,611 |
| 0.39 | Queen's Pawn Game | Under 1400 | d4 d5 e3 | Nc6 (+0.5) | Nf6 (+0.1) | 22,839,900 |
| 0.38 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 O-O | e5 (+0.3) | d5 (+0.7) | 84,886 |
| 0.38 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 Bb7 | Bc4 (+0.7) | Bd3 (+1.1) | 33,769 |
| 0.38 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Bc4 | d6 (+0.4) | Nf6 (0.0) | 2,176,520 |
| 0.38 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Bc4 | d6 (+0.4) | Nf6 (0.0) | 7,077,241 |
| 0.38 | Sicilian Defense | 1400–1800 | e4 c5 c3 Nc6 d4 cxd4 cxd4 | e6 (+0.7) | d5 (+0.3) | 2,896,722 |
| 0.38 | French Defense | 1800+ | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 Bd7 b4 | c4 (+0.9) | cxd4 (+0.5) | 287,722 |
| 0.38 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 e6 Bg5 Be7 Bb5+ | c6 (+0.8) | Nbd7 (+0.4) | 63,973 |
| 0.38 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 e6 Bg5 Be7 Bb5+ | c6 (+0.8) | Nbd7 (+0.4) | 63,973 |
| 0.38 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nf6 O-O | e6 (+0.8) | Nc6 (+0.5) | 232,328 |
| 0.37 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ | Nc3 (-0.3) | Bd2 (+0.1) | 2,119,997 |
| 0.37 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ | Nc3 (-0.3) | Bd2 (+0.1) | 1,421,180 |
| 0.37 | Queen's Gambit | 1800+ | d4 d5 c4 c6 Nc3 dxc4 | a4 (-0.1) | e3 (+0.3) | 781,239 |
| 0.37 | Queen's Gambit | 1800+ | d4 d5 c4 dxc4 Nc3 c6 | a4 (-0.1) | e3 (+0.3) | 471,670 |
| 0.37 | French Defense | Under 1400 | e4 e6 Nf3 d5 Nc3 dxe4 Nxe4 | Nf6 (+0.9) | Nd7 (+0.5) | 345,881 |
| 0.37 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 e5 Bf5 Nf3 e6 Bg5 | Be7 (-0.1) | Qb6 (-0.5) | 146,862 |
| 0.37 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 Nc3 dxe4 Nxe4 Bf5 Nc5 | e6 (-0.1) | e5 (-0.4) | 20,391 |
| 0.37 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 Ne2 | Bg4 (+0.3) | e5 (-0.1) | 97,809 |
| 0.37 | Scandinavian Defense | Under 1400 | e4 d5 e5 d4 Nf3 Nc6 Bb5 Bd7 d3 | a6 (+0.5) | e6 (+0.2) | 11,564 |
| 0.37 | Scandinavian Defense | Under 1400 | e4 d5 Nc3 d4 Nce2 e5 d3 | Nc6 (-0.1) | c5 (-0.5) | 187,744 |
| 0.37 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 Bc4 Nc6 Qh5 | g6 (0.0) | e6 (-0.4) | 13,015 |
| 0.37 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Bc4 Nf6 Bd2 | Bg4 (+1.1) | Bf5 (+0.7) | 95,366 |
| 0.37 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Be2 Bg4 h3 | Bh5 (+0.8) | Bxf3 (+0.4) | 54,373 |
| 0.36 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4 Ng4 Qxe4+ Ne3 Be6 | O-O (-0.8) | Nc3 (-0.5) | 1,609 |
| 0.36 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qe7 | d4 (-0.9) | Nc4 (-0.5) | 256,872 |
| 0.36 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 d6 d4 Bd7 | d5 (+0.7) | Bxc6 (+1.0) | 461,090 |
| 0.36 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Nf6 Nf3 Ne4 | Bd3 (+0.2) | Bb5 (+0.6) | 248,178 |
| 0.36 | London System | Under 1400 | d4 d5 Bf4 Nf6 e3 Nc6 Nf3 Ne4 | Bd3 (+0.2) | Bb5 (+0.6) | 248,178 |
| 0.36 | Queen's Gambit | Under 1400 | d4 d5 c4 Nf6 Nc3 Bf5 | Nf3 (+0.4) | Qb3 (+0.7) | 391,916 |
| 0.36 | Queen's Gambit | 1400–1800 | d4 d5 c4 Nf6 Nc3 Bf5 | Nf3 (+0.4) | Qb3 (+0.7) | 1,397,131 |
| 0.36 | Queen's Gambit | 1800+ | d4 d5 c4 Nf6 Nc3 Bf5 | Nf3 (+0.4) | Qb3 (+0.7) | 689,345 |
| 0.36 | King's Pawn Game | 1400–1800 | e4 e5 f4 | d5 (-0.1) | exf4 (-0.5) | 40,283,306 |
| 0.36 | King's Pawn Game | 1800+ | e4 e5 d4 Nc6 d5 Nce7 f4 | exf4 (0.0) | Ng6 (-0.3) | 391,858 |
| 0.36 | French Defense | Under 1400 | e4 e6 d4 d5 Nc3 Nf6 Bg5 | Be7 (+0.7) | dxe4 (+0.3) | 95,169 |
| 0.36 | French Defense | 1400–1800 | e4 e6 d4 d5 Nc3 Nf6 Bg5 | Be7 (+0.7) | dxe4 (+0.3) | 496,651 |
| 0.36 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 Bg5 | Be7 (+0.7) | dxe4 (+0.3) | 2,531,521 |
| 0.36 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng3 | Bg4 (+0.4) | h5 (0.0) | 982,282 |
| 0.36 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng3 Bg4 Qd3 | e6 (+0.8) | Qc7 (+0.5) | 19,773 |
| 0.36 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nd2 dxe4 Nxe4 Nf6 Ng3 | Bg4 (+0.4) | h5 (0.0) | 982,282 |
| 0.36 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 e3 Bb4 cxd5 | Nxd5 (+0.4) | exd5 (0.0) | 70,773 |
| 0.35 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 O-O Nf6 d3 g6 | Bg5 (-0.3) | d4 (0.0) | 7,604 |
| 0.35 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 f6 | Bd3 (+0.5) | Bg3 (+0.9) | 132,873 |
| 0.35 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 f6 | Bd3 (+0.5) | Bg3 (+0.9) | 175,111 |
| 0.35 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Nc3 | a6 (+0.4) | Nd4 (0.0) | 1,970,126 |
| 0.35 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 | a6 (+0.4) | Nd4 (0.0) | 5,937,059 |
| 0.35 | King's Pawn Game | Under 1400 | e4 e5 Nc3 Nf6 Nf3 Nc6 Bb5 | a6 (+0.4) | Nd4 (0.0) | 5,937,059 |
| 0.35 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 | Bd7 (+0.6) | cxd4 (+0.2) | 118,709 |
| 0.35 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 | Bd7 (+0.6) | cxd4 (+0.2) | 770,122 |
| 0.35 | French Defense | 1800+ | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 Bd3 | Bd7 (+0.6) | cxd4 (+0.2) | 1,583,563 |
| 0.35 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 | Nf6 (+0.5) | c5 (+0.2) | 2,300,689 |
| 0.34 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 | Bxc6 (-0.1) | O-O (+0.3) | 9,321,605 |
| 0.34 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 O-O d5 | exd5 (+1.3) | Nxe5 (+1.7) | 45,495 |
| 0.34 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 | Re1 (+0.1) | d4 (+0.5) | 172,612 |
| 0.34 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O h6 | Bh4 (+0.9) | Bf4 (+1.2) | 36,685 |
| 0.34 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O h6 | Bh4 (+0.9) | Bf4 (+1.2) | 88,658 |
| 0.34 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O h6 | Bh4 (+0.9) | Bf4 (+1.2) | 28,031 |
| 0.34 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 Bf5 Nf3 h6 | Bd3 (+0.2) | c4 (+0.5) | 125,653 |
| 0.34 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 a6 | Bd3 (+0.1) | cxd5 (+0.4) | 210,976 |
| 0.34 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 Qf3 e6 c3 | Nf6 (-0.8) | Ne5 (-1.1) | 233,989 |
| 0.34 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 d3 e6 Be3 | Nf6 (-0.3) | d5 (-0.6) | 30,522 |
| 0.34 | French Defense | Under 1400 | e4 e6 Nf3 d5 e5 c5 d4 | Nc6 (+0.3) | cxd4 (0.0) | 978,721 |
| 0.34 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 c3 Nc6 Bb5 | Bd7 (-0.1) | Qa5 (-0.4) | 230,756 |
| 0.34 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 Nf3 | Nc6 (+0.3) | cxd4 (0.0) | 1,849,411 |
| 0.34 | French Defense | Under 1400 | e4 e6 e5 d5 d4 c5 Nf3 | Nc6 (+0.3) | cxd4 (0.0) | 1,849,411 |
| 0.34 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 c3 Nc6 Bb5 | Bd7 (-0.1) | Qa5 (-0.4) | 1,011,542 |
| 0.34 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 Nf3 | Nc6 (+0.3) | cxd4 (0.0) | 3,649,140 |
| 0.34 | French Defense | 1400–1800 | e4 e6 Nf3 d5 e5 c5 d4 | Nc6 (+0.3) | cxd4 (0.0) | 1,928,607 |
| 0.34 | French Defense | 1800+ | e4 e6 d4 d5 e5 c5 c3 Nc6 Bb5 | Bd7 (-0.1) | Qa5 (-0.4) | 735,619 |
| 0.34 | French Defense | 1800+ | e4 e6 d4 d5 e5 c5 Nf3 | Nc6 (+0.3) | cxd4 (0.0) | 1,368,796 |
| 0.34 | French Defense | 1800+ | e4 e6 Nf3 d5 e5 c5 d4 | Nc6 (+0.3) | cxd4 (0.0) | 648,832 |
| 0.34 | Caro-Kann Defense | Under 1400 | e4 c6 Nc3 d5 d3 | dxe4 (+0.3) | d4 (0.0) | 248,848 |
| 0.34 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 e6 Ne5 | Bd6 (+0.3) | Nd7 (0.0) | 45,908 |
| 0.34 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nf6 O-O e6 c4 | Qd8 (+0.9) | Qd7 (+0.6) | 17,595 |
| 0.34 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Nf6 Bd2 | Bg4 (+1.1) | Bf5 (+0.7) | 199,886 |
| 0.34 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nc6 Nc3 Qd7 d4 | O-O-O (+0.4) | e6 (+0.1) | 7,389 |
| 0.34 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 Bxg3 hxg3 | Nc6 (+0.5) | Nbd7 (+0.2) | 151,554 |
| 0.34 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 Bxg3 hxg3 Nc6 Nbd2 | Bd7 (+0.9) | Qe7 (+0.6) | 21,800 |
| 0.34 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 | Nc6 (+0.5) | Nf6 (+0.2) | 24,608,298 |
| 0.34 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 c4 | Bg4 (+0.9) | e6 (+0.6) | 1,110,242 |
| 0.34 | Dutch Defense | Under 1400 | d4 f5 Nc3 Nf6 f3 | e6 (+0.6) | d5 (+0.3) | 23,728 |
| 0.34 | Dutch Defense | 1400–1800 | d4 f5 Nc3 Nf6 f3 | e6 (+0.6) | d5 (+0.3) | 30,619 |
| 0.33 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 d6 d4 exd4 Nxd4 Bd7 | Nxc6 (+0.4) | Nc3 (+0.7) | 1,200,074 |
| 0.33 | Queen's Gambit | Under 1400 | d4 d5 c4 e6 Nc3 c5 | Nf3 (0.0) | cxd5 (+0.3) | 399,545 |
| 0.33 | Queen's Gambit | 1400–1800 | d4 d5 c4 e6 Nc3 c5 | Nf3 (0.0) | cxd5 (+0.3) | 1,225,105 |
| 0.33 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O | Bg4 (+0.6) | a5 (+0.3) | 386,666 |
| 0.33 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 | Bg4 (+0.6) | a5 (+0.3) | 419,479 |
| 0.33 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 c3 e6 d4 cxd4 Nxd4 | Nxd4 (+0.3) | Nf6 (0.0) | 24,894 |
| 0.33 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 e3 e6 Nc3 | Bb4 (+0.1) | c5 (-0.2) | 242,083 |
| 0.33 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 Nf3 e6 Nc3 | Bb4 (+0.1) | c5 (-0.2) | 242,083 |
| 0.32 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O c5 | Qa4+ (+2.3) | Bb5+ (+2.6) | 17,777 |
| 0.32 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 b4 | Bb6 (+0.2) | Bxb4 (-0.1) | 2,770,419 |
| 0.32 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 | Bc5 (+0.3) | Nd4 (0.0) | 2,395,898 |
| 0.32 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 Nc3 | e6 (-0.1) | Nc6 (-0.4) | 65,954 |
| 0.32 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 Bf4 Bf5 Nc3 | Nb4 (+0.3) | e6 (0.0) | 164,580 |
| 0.32 | Queen's Pawn Game | Under 1400 | d4 d5 Nc3 Nf6 Nf3 | Nc6 (+0.2) | e6 (-0.1) | 2,660,520 |
| 0.31 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Nd5 | Bc4 (+0.1) | c4 (+0.4) | 153,991 |
| 0.31 | French Defense | Under 1400 | e4 e6 Nf3 d5 exd5 exd5 Nc3 | Nf6 (0.0) | d4 (-0.4) | 746,932 |
| 0.31 | French Defense | Under 1400 | e4 e6 Nc3 d5 exd5 exd5 Nf3 | Nf6 (0.0) | d4 (-0.4) | 204,452 |
| 0.31 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 Nc3 | Nf6 (0.0) | d4 (-0.4) | 1,049,454 |
| 0.31 | French Defense | 1400–1800 | e4 e6 Nc3 d5 exd5 exd5 Nf3 | Nf6 (0.0) | d4 (-0.4) | 279,126 |
| 0.31 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 O-O Be7 Re1 | O-O (+0.6) | c5 (+0.3) | 23,390 |
| 0.31 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 d3 Nc6 f4 | Bf5 (-0.2) | e6 (-0.5) | 61,503 |
| 0.31 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 f4 Nc6 d3 | Bf5 (-0.2) | e6 (-0.5) | 19,477 |
| 0.31 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Bd2 Qc7 Nf3 Nf6 Be2 | Bg4 (+0.7) | Bf5 (+0.4) | 19,160 |
| 0.31 | Scandinavian Defense | 1800+ | e4 d5 e5 c5 Nf3 | Nc6 (0.0) | Bg4 (-0.3) | 366,411 |
| 0.30 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Qf3 Be7 | Bxc6+ (-0.4) | Bd3 (-0.1) | 58,372 |
| 0.30 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4 exd4 d3 d6 | O-O (+1.2) | c3 (+1.5) | 163,233 |
| 0.30 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 | Bxc6 (0.0) | Ba4 (+0.3) | 8,095,981 |
| 0.30 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qf6 Nxc6 Qxc6 | Nc3 (+0.5) | Bd3 (+0.8) | 482,212 |
| 0.30 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 g3 | d5 (+0.1) | h5 (-0.2) | 73,528 |
| 0.30 | French Defense | Under 1400 | e4 e6 Nf3 d5 e5 c5 d4 Nc6 Bb5 | Bd7 (0.0) | cxd4 (-0.3) | 466,492 |
| 0.30 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 Nf3 Nc6 Bb5 | Bd7 (0.0) | cxd4 (-0.3) | 466,492 |
| 0.30 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 Nf3 Nc6 Bb5 | Bd7 (0.0) | cxd4 (-0.3) | 1,186,059 |
| 0.30 | French Defense | 1400–1800 | e4 e6 Nf3 d5 e5 c5 d4 Nc6 Bb5 | Bd7 (0.0) | cxd4 (-0.3) | 1,186,059 |
| 0.30 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 Bg5 | Be7 (+0.3) | Ne7 (0.0) | 17,354 |
| 0.30 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nf6 O-O e6 d3 | Bd6 (+0.7) | Qd7 (+0.4) | 10,481 |
| 0.30 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d4 | Bg4 (+1.1) | Bf5 (+0.8) | 447,864 |
| 0.30 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Bc4 Nf6 h3 | Bf5 (+0.4) | c5 (+0.1) | 54,440 |
| 0.30 | Dutch Defense | 1800+ | d4 f5 Nc3 Nf6 Bg5 d5 f3 | e6 (+0.6) | Nc6 (+0.3) | 10,050 |
| 0.29 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 Na5 | Nxe5 (+0.3) | O-O (+0.6) | 86,215 |
| 0.29 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 d6 | Bc4 (-0.1) | Bb5 (+0.2) | 104,029 |
| 0.29 | Queen's Gambit | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 c5 | Nf3 (+0.2) | cxd5 (+0.4) | 64,090 |
| 0.29 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 Nc3 | d5 (+0.7) | Qc7 (+0.4) | 43,855 |
| 0.29 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 Nc3 | d5 (+0.7) | Qc7 (+0.4) | 103,608 |
| 0.29 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 d3 | a6 (+0.1) | d5 (-0.2) | 1,775,219 |
| 0.29 | Sicilian Defense | 1800+ | e4 c5 Bc4 e6 d3 | a6 (+0.1) | d5 (-0.2) | 775,926 |
| 0.29 | French Defense | 1800+ | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 | Bd7 (+0.5) | Nh6 (+0.2) | 1,214,750 |
| 0.29 | French Defense | 1800+ | e4 e6 Nf3 d5 e5 c5 b4 | b6 (+0.1) | cxb4 (-0.2) | 828,803 |
| 0.29 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 Qf3 | Bg4 (-0.9) | Nc6 (-1.2) | 87,172 |
| 0.29 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 Qf3 | Bg4 (-0.9) | Nc6 (-1.2) | 110,035 |
| 0.29 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 | Nf6 (+0.5) | Nc6 (+0.2) | 1,421,185 |
| 0.28 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 d6 d3 Be7 | Nc3 (0.0) | a4 (+0.3) | 131,486 |
| 0.28 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 d6 d3 Be7 | Nc3 (0.0) | a4 (+0.3) | 249,801 |
| 0.28 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 Nxe5 d6 | Nxc6 (+1.1) | Nf3 (+1.4) | 188,746 |
| 0.28 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Nf6 Nf3 e6 | Bd3 (+0.2) | c4 (+0.5) | 1,130,276 |
| 0.28 | London System | Under 1400 | d4 d5 Bf4 Nf6 e3 Nc6 Nf3 e6 | Bd3 (+0.2) | c4 (+0.5) | 1,130,276 |
| 0.28 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Nc6 | Bd3 (+0.2) | c4 (+0.5) | 510,481 |
| 0.28 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Nf6 Nf3 e6 | Bd3 (+0.2) | c4 (+0.5) | 1,165,514 |
| 0.28 | Queen's Gambit | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Nf3 c5 | Bg5 (-0.1) | e3 (+0.2) | 175,932 |
| 0.28 | Queen's Gambit | Under 1400 | d4 d5 c4 Nf6 Nc3 dxc4 | e4 (-0.1) | e3 (+0.2) | 1,070,681 |
| 0.28 | Queen's Gambit | 1400–1800 | d4 d5 c4 dxc4 Nc3 Nf6 | e4 (-0.1) | e3 (+0.2) | 2,092,725 |
| 0.28 | Queen's Gambit | 1400–1800 | d4 d5 c4 Nf6 Nc3 dxc4 | e4 (-0.1) | e3 (+0.2) | 1,520,742 |
| 0.28 | Queen's Gambit | 1800+ | d4 d5 c4 dxc4 Nc3 Nf6 | e4 (-0.1) | e3 (+0.2) | 1,019,450 |
| 0.28 | Queen's Gambit | 1800+ | d4 d5 c4 Nf6 Nc3 dxc4 | e4 (-0.1) | e3 (+0.2) | 701,542 |
| 0.28 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 h3 | Bd6 (0.0) | c5 (-0.2) | 298,365 |
| 0.28 | French Defense | 1400–1800 | e4 e6 d4 d5 exd5 exd5 Nc3 Nf6 Bd3 | Bd6 (+0.2) | Nc6 (-0.1) | 145,889 |
| 0.28 | French Defense | 1400–1800 | e4 e6 Nc3 d5 exd5 exd5 d4 Nf6 Bd3 | Bd6 (+0.2) | Nc6 (-0.1) | 145,889 |
| 0.28 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nc3 dxe4 f3 | Nf6 (-0.3) | exf3 (-0.6) | 578,062 |
| 0.28 | Scandinavian Defense | Under 1400 | e4 d5 e5 d4 Nf3 Nc6 Bb5 | Bd7 (+0.3) | e6 (0.0) | 263,089 |
| 0.28 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Bd2 | Qc7 (+0.9) | Nf6 (+0.7) | 614,865 |
| 0.28 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 d4 Nc6 Nf3 Bg4 Be2 O-O-O Nc3 | Qh5 (+0.3) | Qa5 (0.0) | 25,362 |
| 0.28 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nf3 Nf6 Bg5 | Be7 (+0.2) | dxc4 (0.0) | 232,497 |
| 0.28 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nf3 Nf6 Bg5 | Be7 (+0.2) | dxc4 (0.0) | 1,045,070 |
| 0.28 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 c4 e6 Bg5 | Be7 (+0.2) | dxc4 (0.0) | 1,045,070 |
| 0.28 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nf3 Nf6 Bg5 | Be7 (+0.2) | dxc4 (0.0) | 1,253,708 |
| 0.28 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 c4 e6 Bg5 | Be7 (+0.2) | dxc4 (0.0) | 1,253,708 |
| 0.28 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Bd3 e6 Nd2 | Be7 (+0.6) | b6 (+0.3) | 22,665 |
| 0.27 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 Nxe4 O-O O-O | Nxe4 (+0.5) | Nd5 (+0.7) | 35,417 |
| 0.27 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Bxc6 dxc6 Nxe5 Bd6 | Nf3 (-0.3) | d4 (0.0) | 125,113 |
| 0.27 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 O-O | Nf6 (+0.3) | Ne7 (0.0) | 935,302 |
| 0.27 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 h3 | Nf6 (-0.1) | c5 (-0.4) | 564,057 |
| 0.27 | Sicilian Defense | Under 1400 | e4 c5 d4 cxd4 Qxd4 Nc6 Qc3 | e5 (-0.3) | Nf6 (-0.6) | 285,642 |
| 0.27 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Nf6 Bd2 Bg4 Ne4 | Qc7 (+0.6) | Qd5 (+0.3) | 23,196 |
| 0.27 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d4 Bg4 Bc4 | e6 (+0.3) | Nc6 (0.0) | 67,972 |
| 0.27 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Bc4 Bg4 d4 | e6 (+0.3) | Nc6 (0.0) | 39,795 |
| 0.27 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nc6 O-O O-O-O Nc3 | Qd7 (+0.2) | Qf5 (-0.1) | 52,144 |
| 0.27 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Ne5 | c5 (+0.4) | O-O (+0.1) | 455,571 |
| 0.27 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 Nf3 e6 e3 Bd6 Ne5 | c5 (+0.4) | O-O (+0.1) | 455,571 |
| 0.27 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 Bf4 e6 e3 Bd6 Ne5 | c5 (+0.4) | O-O (+0.1) | 455,571 |
| 0.27 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 e3 | O-O (+0.4) | Bxc3+ (+0.1) | 27,968 |
| 0.27 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 e3 Bb4 Nf3 | O-O (+0.4) | Bxc3+ (+0.1) | 19,295 |
| 0.27 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 e3 | O-O (+0.4) | Bxc3+ (+0.1) | 42,367 |
| 0.27 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 e3 Bb4 Nf3 | O-O (+0.4) | Bxc3+ (+0.1) | 22,213 |
| 0.26 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 O-O | O-O (+0.4) | d5 (+0.7) | 192,899 |
| 0.26 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 Qf6 | Qe2 (0.0) | Qf3 (+0.3) | 690,857 |
| 0.26 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qf6 Nxc6 Bc5 | Qe2 (0.0) | Qf3 (+0.3) | 82,307 |
| 0.26 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 O-O O-O a6 | Nxc6 (+0.2) | Nc2 (+0.5) | 11,403 |
| 0.26 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Bb6 Nc3 Nf6 | Nxc6 (+0.2) | Qd2 (+0.4) | 22,225 |
| 0.26 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Nf6 Nf3 a6 | Bd3 (+0.2) | c4 (+0.4) | 303,951 |
| 0.26 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 Re1 | Nf6 (+0.5) | Nd6 (+0.2) | 372,426 |
| 0.26 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Nc3 Nf6 d3 | Bc5 (+0.1) | d5 (-0.2) | 2,678,211 |
| 0.26 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 Qf3 | Nc6 (0.0) | c6 (-0.3) | 2,783,420 |
| 0.26 | King's Pawn Game | Under 1400 | e4 e5 Nc3 Nf6 Nf3 Nc6 d3 | Bc5 (+0.1) | d5 (-0.2) | 2,678,211 |
| 0.26 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Nc3 Nf6 d3 | Bc5 (+0.1) | d5 (-0.2) | 1,838,926 |
| 0.26 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 Qf3 | Nc6 (0.0) | c6 (-0.3) | 1,732,413 |
| 0.26 | King's Pawn Game | 1400–1800 | e4 e5 Nc3 Nc6 Nf3 Nf6 d3 | Bc5 (+0.1) | d5 (-0.2) | 1,838,926 |
| 0.26 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Nc3 Nf6 d3 | Bc5 (+0.1) | d5 (-0.2) | 514,758 |
| 0.26 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bc4 e6 Nc3 Nf6 d3 | d5 (0.0) | a6 (-0.2) | 263,758 |
| 0.26 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 | e5 (+0.5) | Nf6 (+0.2) | 3,352,274 |
| 0.26 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Nc3 | e6 (+0.5) | e5 (+0.3) | 2,146,511 |
| 0.26 | Sicilian Defense | Under 1400 | e4 c5 d4 cxd4 Qxd4 Nc6 Qe3 | e5 (+0.2) | Nf6 (0.0) | 752,555 |
| 0.26 | Sicilian Defense | Under 1400 | e4 c5 Nc3 Nc6 Nf3 | e6 (+0.5) | e5 (+0.3) | 1,396,580 |
| 0.26 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 | e5 (+0.5) | Nf6 (+0.2) | 19,257,731 |
| 0.26 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Nc3 | e6 (+0.5) | e5 (+0.3) | 4,147,912 |
| 0.26 | Sicilian Defense | 1400–1800 | e4 c5 d4 cxd4 Qxd4 Nc6 Qe3 | e5 (+0.2) | Nf6 (0.0) | 1,095,182 |
| 0.26 | Sicilian Defense | 1400–1800 | e4 c5 Nc3 Nc6 Nf3 | e6 (+0.5) | e5 (+0.3) | 2,466,530 |
| 0.26 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 | e5 (+0.5) | Nf6 (+0.2) | 26,961,252 |
| 0.26 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Nc3 | e6 (+0.5) | e5 (+0.3) | 3,145,148 |
| 0.26 | Sicilian Defense | 1800+ | e4 c5 Nc3 Nc6 Nf3 | e6 (+0.5) | e5 (+0.3) | 2,014,097 |
| 0.26 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Ne2 | Qb6 (+0.3) | Be7 (+0.1) | 92,784 |
| 0.26 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Bd3 | e6 (+0.2) | Qxd4 (-0.1) | 297,200 |
| 0.26 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 e5 Bf5 Nf3 e6 c4 | Nd7 (+0.4) | Bb4+ (+0.1) | 304,881 |
| 0.26 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Bd3 | e6 (+0.2) | Qxd4 (-0.1) | 337,048 |
| 0.26 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 e5 Bf5 Nf3 e6 c4 | Nd7 (+0.4) | Bb4+ (+0.1) | 193,903 |
| 0.26 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 h3 | e6 (+0.3) | c5 (0.0) | 41,718 |
| 0.26 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 d4 Nc6 Be3 | Nf6 (+0.4) | e5 (+0.1) | 148,840 |
| 0.26 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d4 Bg4 h3 | Bh5 (+1.3) | Bxf3 (+1.1) | 227,504 |
| 0.26 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Bc4 Nf6 Nge2 | Bg4 (+0.6) | a6 (+0.3) | 76,822 |
| 0.26 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 d4 Nc6 Be3 | Nf6 (+0.4) | e5 (+0.1) | 221,836 |
| 0.26 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 Bf4 Bf5 c3 | f6 (+0.4) | e6 (+0.1) | 248,594 |
| 0.26 | Queen's Pawn Game | 1400–1800 | d4 d5 Nc3 Nf6 Bf4 e6 e3 | Bd6 (+0.1) | Bb4 (-0.2) | 864,925 |
| 0.26 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 e3 e6 a3 | Be7 (+0.6) | c6 (+0.3) | 13,319 |
| 0.26 | Dutch Defense | 1400–1800 | d4 f5 Nf3 Nf6 e3 e6 Bd3 | Be7 (+0.6) | b6 (+0.3) | 107,661 |
| 0.26 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Nf3 e6 Bd3 | Be7 (+0.6) | b6 (+0.3) | 107,661 |
| 0.26 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Bd3 e6 Nf3 | Be7 (+0.6) | b6 (+0.3) | 34,244 |
| 0.25 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 h6 O-O Nf6 | d3 (+0.3) | d4 (+0.5) | 1,895,920 |
| 0.25 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 h6 d4 exd4 Nxd4 Nf6 | Nxc6 (+0.5) | Nc3 (+0.8) | 258,945 |
| 0.25 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6 d4 exd4 cxd4 Bb6 O-O Nf6 | Nc3 (+0.2) | h3 (+0.5) | 36,589 |
| 0.25 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 d4 exd4 | Nxd4 (-0.1) | Qxd4 (+0.2) | 548,788 |
| 0.25 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Bc4 | d6 (+0.2) | Qh4 (-0.1) | 180,962 |
| 0.25 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 c3 d5 exd5 Qxd5 d4 Bg4 Be2 | e6 (+0.5) | cxd4 (+0.3) | 348,844 |
| 0.25 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 Nc3 Nf6 d3 | Bg4 (-0.2) | Nc6 (-0.4) | 37,442 |
| 0.25 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 Bg5 | e6 (+0.3) | c5 (0.0) | 1,380,002 |
| 0.25 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 Bg5 | e6 (+0.3) | c5 (0.0) | 1,992,153 |
| 0.25 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 g3 | O-O (+0.3) | Bxc3+ (+0.1) | 44,282 |
| 0.24 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 Qf6 | f3 (0.0) | Qf3 (+0.3) | 58,328 |
| 0.24 | London System | 1400–1800 | d4 d5 Bf4 Bf5 e3 e6 Nf3 a6 | Bd3 (+0.2) | c4 (+0.4) | 145,714 |
| 0.24 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 c5 c3 cxd4 | exd4 (+0.1) | cxd4 (+0.4) | 74,379 |
| 0.24 | Queen's Gambit | Under 1400 | d4 d5 c4 dxc4 e4 b5 Nc3 Bd7 | Nf3 (+0.7) | a4 (+1.0) | 21,784 |
| 0.24 | King's Pawn Game | Under 1400 | e4 e5 d4 exd4 c3 | Nc6 (+0.1) | Qe7 (-0.2) | 3,682,078 |
| 0.24 | King's Pawn Game | 1400–1800 | e4 e5 d4 exd4 c3 | Nc6 (+0.1) | Qe7 (-0.2) | 9,324,857 |
| 0.24 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 c3 | d5 (+0.3) | Nf6 (+0.1) | 5,919,912 |
| 0.24 | Sicilian Defense | 1800+ | e4 c5 c3 Nc6 Nf3 | d5 (+0.3) | Nf6 (+0.1) | 369,642 |
| 0.24 | French Defense | 1800+ | e4 e6 d4 d5 Nd2 | Nf6 (+0.5) | c5 (+0.2) | 7,679,241 |
| 0.24 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 d3 dxe4 Ng5 | Nf6 (-0.1) | exd3 (-0.3) | 63,541 |
| 0.24 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 d3 Be7 Bg5 | O-O (+0.2) | a6 (-0.1) | 27,646 |
| 0.24 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 Bxg3 hxg3 Nc6 Bb5 | Qd6 (+0.6) | Bd7 (+0.4) | 12,609 |
| 0.24 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 Bxg3 hxg3 Nc6 c4 | Bd7 (+0.8) | O-O (+0.5) | 9,597 |
| 0.24 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Nc3 e6 e3 | Bb4 (+0.5) | b6 (+0.3) | 25,877 |
| 0.24 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 e3 e6 Nc3 | Bb4 (+0.5) | b6 (+0.3) | 18,294 |
| 0.24 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 e3 | Bb4 (+0.5) | b6 (+0.3) | 149,158 |
| 0.24 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 e3 e6 Nc3 | Bb4 (+0.5) | b6 (+0.3) | 74,066 |
| 0.24 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 e3 | Bb4 (+0.5) | b6 (+0.3) | 204,696 |
| 0.23 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Bf5 | Nf3 (+0.2) | c4 (+0.5) | 1,886,140 |
| 0.23 | London System | Under 1400 | d4 d5 Bf4 Bf5 e3 Nc6 | Nf3 (+0.2) | c4 (+0.5) | 554,377 |
| 0.23 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Bf5 | Nf3 (+0.2) | c4 (+0.5) | 2,236,297 |
| 0.23 | London System | 1400–1800 | d4 d5 Bf4 Bf5 e3 Nc6 | Nf3 (+0.2) | c4 (+0.5) | 570,123 |
| 0.23 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 Bf5 Nf3 c6 | Bd3 (+0.1) | c4 (+0.4) | 175,086 |
| 0.23 | London System | 1800+ | d4 d5 Bf4 Bf5 e3 Nc6 | Nf3 (+0.2) | c4 (+0.5) | 131,125 |
| 0.23 | London System | 1800+ | d4 d5 Bf4 Nc6 e3 Bf5 | Nf3 (+0.2) | c4 (+0.5) | 669,249 |
| 0.23 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 O-O b4 | Bb6 (+0.3) | Be7 (+0.1) | 146,751 |
| 0.23 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 d4 exd4 Nxd4 Bd7 O-O | Nf6 (+0.7) | g6 (+0.4) | 333,410 |
| 0.23 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 O-O Bd7 Re1 | Nf6 (+0.5) | g5 (+0.3) | 205,273 |
| 0.23 | Sicilian Defense | Under 1400 | e4 c5 d4 cxd4 Nf3 | Nc6 (+0.3) | e5 (+0.1) | 410,508 |
| 0.23 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb3 Nf6 Bd3 | Be7 (+0.1) | d5 (-0.2) | 27,188 |
| 0.23 | Sicilian Defense | 1400–1800 | e4 c5 d4 cxd4 Nf3 | Nc6 (+0.3) | e5 (+0.1) | 1,525,412 |
| 0.23 | Sicilian Defense | 1800+ | e4 c5 d4 cxd4 Nf3 | Nc6 (+0.3) | e5 (+0.1) | 2,146,780 |
| 0.23 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 Bg5 | O-O (+0.2) | Qe7+ (-0.1) | 108,850 |
| 0.23 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 Bg5 | O-O (+0.2) | Qe7+ (-0.1) | 217,442 |
| 0.23 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 f4 | a6 (+0.4) | O-O (+0.2) | 372,255 |
| 0.23 | French Defense | 1800+ | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 Bg5 | O-O (+0.2) | Qe7+ (-0.1) | 217,442 |
| 0.23 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 c3 | Nc6 (+0.3) | Nd7 (+0.1) | 95,264 |
| 0.23 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 Nc3 dxe4 Nxe4 | Bf5 (+0.5) | Nf6 (+0.3) | 756,747 |
| 0.23 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 c3 | Nc6 (+0.3) | Nd7 (+0.1) | 338,102 |
| 0.23 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 Nc3 dxe4 Nxe4 | Bf5 (+0.5) | Nf6 (+0.3) | 1,586,198 |
| 0.23 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 e5 Bf5 h4 h5 Bg5 | Qa5+ (+0.2) | Qb6 (0.0) | 200,781 |
| 0.23 | Scandinavian Defense | Under 1400 | e4 d5 Nf3 dxe4 Ne5 | Nf6 (-1.1) | Nd7 (-1.4) | 1,442,584 |
| 0.23 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 d4 Nc6 Nf3 Bg4 c3 | Bxf3 (+0.2) | e5 (-0.1) | 97,399 |
| 0.23 | Scandinavian Defense | 1400–1800 | e4 d5 Nf3 dxe4 Ne5 | Nf6 (-1.1) | Nd7 (-1.4) | 759,884 |
| 0.23 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O cxd5 | exd5 (+0.2) | Nxd5 (0.0) | 66,577 |
| 0.22 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 | Qf3 (0.0) | Bd3 (+0.2) | 2,080,900 |
| 0.22 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 O-O Nf6 d3 h6 | Nc3 (-0.2) | Re1 (0.0) | 9,108 |
| 0.22 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 d3 | Nxc4 (-0.1) | h6 (-0.3) | 133,590 |
| 0.22 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 O-O | d5 (+0.7) | e6 (+0.5) | 105,875 |
| 0.22 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 O-O | d5 (+0.7) | e6 (+0.5) | 401,516 |
| 0.22 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 Nf3 a6 a3 | b5 (0.0) | d5 (-0.2) | 449,847 |
| 0.22 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 Nc3 Nf6 Bb5+ | Nc6 (+0.1) | Bd7 (-0.1) | 181,565 |
| 0.22 | Scandinavian Defense | 1800+ | e4 d5 e5 c5 f4 Nc6 Bb5 | Bf5 (-0.3) | Bd7 (-0.5) | 44,750 |
| 0.22 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 cxd5 exd5 Bf4 | Nc6 (+0.3) | c6 (+0.1) | 74,992 |
| 0.22 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 Nc3 e6 Nb5 | Bd6 (+0.3) | Bb4+ (+0.1) | 534,929 |
| 0.22 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 Nc3 | Nf6 (+0.2) | Bf5 (0.0) | 2,815,626 |
| 0.22 | Queen's Pawn Game | Under 1400 | d4 d5 Nc3 Nf6 Bf4 e6 Nb5 | Bd6 (+0.3) | Bb4+ (+0.1) | 534,929 |
| 0.22 | Queen's Pawn Game | 1400–1800 | d4 d5 Nc3 Nf6 Bf4 e6 Nb5 | Bd6 (+0.3) | Bb4+ (+0.1) | 570,498 |
| 0.22 | Dutch Defense | Under 1400 | d4 f5 e3 Nf6 Bd3 | e6 (+0.4) | d6 (+0.2) | 60,109 |
| 0.22 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Bd3 | e6 (+0.4) | d6 (+0.2) | 157,853 |
| 0.21 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 | d4 (0.0) | d3 (+0.2) | 6,116,922 |
| 0.21 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 | d4 (0.0) | d3 (+0.2) | 4,204,835 |
| 0.21 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O O-O c3 a6 | a4 (+0.2) | d4 (+0.4) | 61,122 |
| 0.21 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Bc5 | O-O (+0.3) | c3 (+0.5) | 494,670 |
| 0.21 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 | Bg5 (+0.9) | Bf4 (+1.1) | 604,118 |
| 0.21 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 | Bg5 (+0.9) | Bf4 (+1.1) | 1,210,439 |
| 0.21 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 | Bg5 (+0.9) | Bf4 (+1.1) | 447,249 |
| 0.21 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 d6 Nc3 Nf6 | Nxc6 (+0.6) | Bf4 (+0.8) | 242,798 |
| 0.21 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d3 | Nf6 (0.0) | Nd6 (-0.2) | 37,833 |
| 0.21 | King's Pawn Game | 1400–1800 | e4 e5 f4 d5 exd5 e4 Bc4 | Nf6 (-0.1) | c6 (-0.3) | 74,889 |
| 0.21 | King's Pawn Game | 1800+ | e4 e5 d4 Nc6 d5 Nce7 Nc3 | Ng6 (+0.8) | a6 (+0.6) | 155,962 |
| 0.21 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bc4 e6 Nc3 Nf6 O-O | d5 (0.0) | Nxe4 (-0.2) | 156,303 |
| 0.21 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 Bc4 Nf6 Bg5 | Be7 (-0.1) | h6 (-0.3) | 16,423 |
| 0.21 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 Nc3 Nf6 Be3 | Bb4 (-0.2) | Rb8 (-0.4) | 47,716 |
| 0.21 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 Bc4 Nf6 Bg5 | Be7 (-0.1) | h6 (-0.3) | 94,327 |
| 0.21 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3 | Qb6 (+0.7) | a6 (+0.5) | 984,605 |
| 0.21 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 exd5 cxd5 Bb5+ | Nc6 (+0.3) | Bd7 (+0.1) | 266,074 |
| 0.21 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 | e6 (+0.5) | Nd7 (+0.3) | 854,331 |
| 0.21 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nf6 d3 | e6 (+0.3) | Nc6 (+0.1) | 28,689 |
| 0.21 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 d4 Nc6 Nf3 | Bg4 (+0.4) | e5 (+0.2) | 914,501 |
| 0.21 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 d4 Nc6 Nf3 | Bg4 (+0.4) | e5 (+0.2) | 922,716 |
| 0.21 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 e6 Bd3 | Be7 (+0.7) | b6 (+0.5) | 74,703 |
| 0.21 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 e3 e6 Bd3 | Be7 (+0.7) | b6 (+0.5) | 58,610 |
| 0.20 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6 d4 exd4 cxd4 Bb6 O-O Bg4 | Be3 (+0.2) | Bb5 (+0.4) | 117,019 |
| 0.20 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6 | h3 (+0.1) | c3 (+0.3) | 1,134,811 |
| 0.20 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Be7 O-O d6 | c3 (+0.2) | d4 (+0.4) | 114,105 |
| 0.20 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 Be7 | O-O (+0.4) | d4 (+0.6) | 142,253 |
| 0.20 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 Qf6 | Qe2 (+0.1) | Qf3 (+0.3) | 86,606 |
| 0.20 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qf6 Nxc6 dxc6 | Nc3 (+0.3) | Bd3 (+0.5) | 166,049 |
| 0.20 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 Nb4 | Bd3 (+0.2) | Bb5+ (+0.4) | 436,525 |
| 0.20 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Bc4 | Nf6 (+0.1) | Qh4 (-0.1) | 179,514 |
| 0.20 | King's Pawn Game | Under 1400 | e4 e5 d4 exd4 Nf3 | Nc6 (+0.1) | Bb4+ (-0.1) | 1,647,875 |
| 0.20 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Bc4 | Nf6 (+0.1) | Qh4 (-0.1) | 393,248 |
| 0.20 | French Defense | Under 1400 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 c4 | c6 (+0.2) | Bb4+ (0.0) | 78,539 |
| 0.20 | French Defense | Under 1400 | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 c4 | c6 (+0.2) | Bb4+ (0.0) | 78,539 |
| 0.20 | French Defense | 1400–1800 | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 c4 | c6 (+0.2) | Bb4+ (0.0) | 570,166 |
| 0.20 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 c4 | c6 (+0.2) | Bb4+ (0.0) | 570,166 |
| 0.20 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 c4 | c6 (+0.2) | Bb4+ (0.0) | 843,884 |
| 0.20 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 c4 Nf6 Nf3 | c6 (+0.2) | Bb4+ (0.0) | 316,090 |
| 0.20 | French Defense | 1800+ | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 c4 | c6 (+0.2) | Bb4+ (0.0) | 843,884 |
| 0.20 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nf3 | Nc6 (+0.3) | g6 (+0.1) | 393,256 |
| 0.20 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 | h6 (0.0) | c5 (-0.2) | 467,308 |
| 0.20 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nd2 dxe4 Nxe4 Nf6 Ng5 | h6 (0.0) | c5 (-0.2) | 467,308 |
| 0.20 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 | e6 (+0.6) | a6 (+0.4) | 972,592 |
| 0.20 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 d3 | Be7 (+0.2) | c5 (0.0) | 229,744 |
| 0.20 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 Nf3 | e6 (+0.6) | a6 (+0.4) | 326,333 |
| 0.20 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 Nf3 e6 d3 | Be7 (+0.2) | c5 (0.0) | 229,744 |
| 0.20 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 d3 e6 Nf3 | Be7 (+0.2) | c5 (0.0) | 39,670 |
| 0.20 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 Qf3 | e6 (0.0) | Nc6 (-0.2) | 53,448 |
| 0.20 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 f4 Nc6 Bc4 | Bf5 (-0.1) | e6 (-0.3) | 9,422 |
| 0.20 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 Bc4 Nc6 f4 | Bf5 (-0.1) | e6 (-0.3) | 26,657 |
| 0.20 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 c4 dxc4 Bxc4 | Nf6 (+0.7) | e5 (+0.5) | 1,060,997 |
| 0.20 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 e3 Be7 Bd3 | O-O (+0.1) | dxc4 (-0.1) | 76,257 |
| 0.19 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 d6 | d4 (+0.4) | c3 (+0.6) | 2,812,849 |
| 0.19 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 | Nc3 (+0.2) | Bd3 (+0.4) | 742,672 |
| 0.19 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 d6 | Bc4 (+0.1) | Na4 (+0.3) | 49,083 |
| 0.19 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Nd5 Bc4 Nb6 | Bb3 (0.0) | Bd3 (+0.2) | 13,330 |
| 0.19 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 | Nc3 (+0.2) | Bd3 (+0.4) | 1,653,760 |
| 0.19 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 d6 | Bc4 (+0.1) | Na4 (+0.3) | 132,619 |
| 0.19 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 Nc3 Bc5 h3 | O-O (+0.2) | d6 (0.0) | 771,806 |
| 0.19 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 Bc5 h3 | O-O (+0.2) | d6 (0.0) | 771,806 |
| 0.19 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 | Bc5 (+0.2) | Nf6 (0.0) | 13,996,280 |
| 0.19 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 Nc3 Nf6 h3 | O-O (+0.2) | d6 (0.0) | 907,657 |
| 0.19 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 | Bc5 (+0.2) | Nf6 (0.0) | 25,338,373 |
| 0.19 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 Bc5 h3 | O-O (+0.2) | d6 (0.0) | 907,657 |
| 0.19 | King's Pawn Game | 1400–1800 | e4 e5 d4 exd4 c3 Nc6 Nf3 | Nf6 (0.0) | dxc3 (-0.2) | 226,173 |
| 0.19 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 | Bc5 (+0.2) | Nf6 (0.0) | 12,687,798 |
| 0.19 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 c3 | e6 (+0.3) | Nf6 (+0.1) | 1,240,046 |
| 0.19 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 c3 | e6 (+0.3) | Nf6 (+0.1) | 5,043,214 |
| 0.19 | Sicilian Defense | 1400–1800 | e4 c5 c3 Nc6 Nf3 | e6 (+0.3) | Nf6 (+0.1) | 657,313 |
| 0.19 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 g3 | Bb4 (-0.1) | Bd6 (-0.3) | 146,143 |
| 0.19 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 g3 | Bb4 (-0.1) | Bd6 (-0.3) | 146,143 |
| 0.19 | Dutch Defense | Under 1400 | d4 f5 e3 Nf6 Bd3 e6 Nc3 | Bb4 (+0.3) | d5 (+0.1) | 3,296 |
| 0.19 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 e3 Bb4 Bd2 | O-O (+0.7) | Bxc3 (+0.5) | 30,063 |
| 0.19 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Bd3 e6 Nc3 | Bb4 (+0.3) | d5 (+0.1) | 8,919 |
| 0.19 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 g3 Bb4 Bg2 O-O Nf3 | d6 (+0.5) | Bxc3+ (+0.3) | 18,911 |
| 0.19 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 e3 Bb4 Bd2 | O-O (+0.7) | Bxc3 (+0.5) | 27,460 |
| 0.18 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Bxc6 bxc6 Nxe5 Nxe4 | Qe2 (+0.3) | O-O (+0.5) | 226,756 |
| 0.18 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 | d3 (+0.4) | O-O (+0.5) | 1,780,373 |
| 0.18 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 c5 | c3 (0.0) | Nf3 (+0.2) | 841,360 |
| 0.18 | London System | 1400–1800 | d4 d5 Bf4 c5 e3 Nf6 | c3 (0.0) | Nf3 (+0.2) | 95,604 |
| 0.18 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 c5 | c3 (0.0) | Nf3 (+0.2) | 1,823,040 |
| 0.18 | Queen's Gambit | 1400–1800 | d4 d5 c4 dxc4 | Nc3 (+0.1) | e4 (+0.3) | 24,410,357 |
| 0.18 | Queen's Gambit | 1800+ | d4 d5 c4 dxc4 | Nc3 (+0.1) | e4 (+0.3) | 10,330,698 |
| 0.18 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 Nc3 | Bc5 (+0.1) | Nxe4 (-0.1) | 6,322,288 |
| 0.18 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 | Bc5 (+0.1) | Nxe4 (-0.1) | 11,730,705 |
| 0.18 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 Nf3 Nc6 Nc3 | Bc5 (+0.1) | Nxe4 (-0.1) | 6,322,288 |
| 0.18 | King's Pawn Game | Under 1400 | e4 e5 Nc3 Nf6 Nf3 Nc6 Bc4 | Bc5 (+0.1) | Nxe4 (-0.1) | 11,730,705 |
| 0.18 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 | Bc5 (+0.1) | Nxe4 (-0.1) | 7,429,855 |
| 0.18 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 Nf3 Nc6 Nc3 | Bc5 (+0.1) | Nxe4 (-0.1) | 6,207,122 |
| 0.18 | King's Pawn Game | 1400–1800 | e4 e5 Nc3 Nc6 Nf3 Nf6 Bc4 | Bc5 (+0.1) | Nxe4 (-0.1) | 7,429,855 |
| 0.18 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 | Bc5 (+0.1) | Nxe4 (-0.1) | 2,817,216 |
| 0.18 | King's Pawn Game | 1800+ | e4 e5 Nc3 Nc6 Bc4 Nf6 Nf3 | Bc5 (+0.1) | Nxe4 (-0.1) | 373,010 |
| 0.18 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bb5 g6 Bxc6 dxc6 h3 | Bg7 (+0.4) | e5 (+0.2) | 59,246 |
| 0.18 | French Defense | Under 1400 | e4 e6 Nf3 d5 Nc3 dxe4 Nxe4 Nf6 Nc3 | Bb4 (+0.2) | Be7 (0.0) | 15,775 |
| 0.18 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 c3 Nc6 Be3 | Qb6 (-0.1) | Nh6 (-0.3) | 107,036 |
| 0.18 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 c3 Nc6 Be3 | Qb6 (-0.1) | Nh6 (-0.3) | 419,253 |
| 0.18 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nf3 Nxc3 bxc3 | Nc6 (+0.4) | g6 (+0.2) | 91,185 |
| 0.18 | Scandinavian Defense | Under 1400 | e4 d5 Nc3 d4 Nd5 | e6 (-0.7) | e5 (-0.9) | 1,493,803 |
| 0.18 | Dutch Defense | Under 1400 | d4 f5 e3 Nf6 Bd3 e6 c3 | Be7 (+0.4) | d5 (+0.2) | 1,796 |
| 0.18 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Bd3 e6 c3 | Be7 (+0.4) | d5 (+0.2) | 6,544 |
| 0.17 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 Bc5 | O-O (+0.4) | c3 (+0.6) | 6,460,748 |
| 0.17 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 Bc5 | O-O (+0.4) | c3 (+0.6) | 4,304,851 |
| 0.17 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 Ne7 | Bc4 (+0.3) | Bd3 (+0.4) | 14,939 |
| 0.17 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 Qf6 | e5 (+0.4) | Qc4 (+0.6) | 1,438,842 |
| 0.17 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 Ne7 | Bc4 (+0.3) | Bd3 (+0.4) | 70,611 |
| 0.17 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 Qf6 | e5 (+0.4) | Qc4 (+0.6) | 634,703 |
| 0.17 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6 b3 g6 | Bb2 (-0.2) | Ba3 (0.0) | 54,790 |
| 0.17 | London System | Under 1400 | d4 d5 Bf4 Bf5 e3 a6 | Nf3 (+0.4) | c4 (+0.6) | 132,023 |
| 0.17 | London System | 1400–1800 | d4 d5 Bf4 Bf5 e3 a6 | Nf3 (+0.4) | c4 (+0.6) | 309,490 |
| 0.17 | London System | 1800+ | d4 d5 Bf4 Bf5 e3 c6 | Nf3 (+0.2) | c4 (+0.4) | 130,558 |
| 0.17 | London System | 1800+ | d4 d5 Bf4 c6 e3 Bf5 | Nf3 (+0.2) | c4 (+0.4) | 788,158 |
| 0.17 | Queen's Gambit | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 | e3 (0.0) | Bf4 (+0.2) | 109,705 |
| 0.17 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Bxc6 dxc6 O-O | Bd6 (0.0) | Nxe4 (-0.1) | 189,481 |
| 0.17 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 O-O | Bd7 (+0.5) | a6 (+0.4) | 3,323,911 |
| 0.17 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 c3 | Nf6 (+0.5) | a6 (+0.4) | 1,395,117 |
| 0.17 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Be2 | O-O (+0.1) | d5 (0.0) | 142,693 |
| 0.17 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Be2 | O-O (+0.1) | d5 (0.0) | 236,217 |
| 0.17 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bc4 e6 Nc3 Nf6 d4 | cxd4 (+0.1) | Nxe4 (-0.1) | 110,483 |
| 0.17 | Sicilian Defense | 1800+ | e4 c5 Bc4 e6 a3 | a6 (-0.2) | Nc6 (-0.4) | 328,712 |
| 0.17 | French Defense | Under 1400 | e4 e6 Nf3 d5 Nc3 dxe4 Nxe4 Nf6 Bd3 | Nxe4 (+0.4) | Be7 (+0.2) | 14,491 |
| 0.17 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 O-O | Nc6 (+0.2) | cxd4 (0.0) | 39,812 |
| 0.17 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 c4 | Bg4 (+0.4) | Nf6 (+0.2) | 77,735 |
| 0.17 | Caro-Kann Defense | Under 1400 | e4 c6 Nc3 d5 e5 | Bf5 (+0.1) | d4 (-0.1) | 247,046 |
| 0.17 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 O-O | Nc6 (+0.2) | cxd4 (0.0) | 69,964 |
| 0.17 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 c4 | Bg4 (+0.4) | Nf6 (+0.2) | 377,658 |
| 0.17 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 c4 | Bg4 (+0.4) | Nf6 (+0.2) | 377,658 |
| 0.17 | Caro-Kann Defense | 1400–1800 | e4 c6 Nc3 d5 e5 | Bf5 (+0.1) | d4 (-0.1) | 284,171 |
| 0.17 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 Bd3 Bg4 c3 | e6 (0.0) | Qc7 (-0.2) | 770,098 |
| 0.17 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 O-O Be7 d3 | O-O (+0.2) | c5 (0.0) | 40,761 |
| 0.17 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 d3 Be7 O-O | O-O (+0.2) | c5 (0.0) | 28,731 |
| 0.17 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 d4 Nc6 c3 | Nf6 (-0.2) | e5 (-0.3) | 159,333 |
| 0.17 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nc6 Nc3 Qd7 d3 | O-O-O (0.0) | e5 (-0.2) | 12,227 |
| 0.17 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 d4 Nc6 c3 | Nf6 (-0.2) | e5 (-0.3) | 187,480 |
| 0.17 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 Bd3 | Nc6 (0.0) | c5 (-0.1) | 1,787,355 |
| 0.16 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 h6 O-O Nf6 d3 a6 | Nc3 (+0.1) | c3 (+0.3) | 69,519 |
| 0.16 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb6 | e5 (+2.3) | d5 (+2.4) | 455,083 |
| 0.16 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb6 | e5 (+2.3) | d5 (+2.4) | 96,225 |
| 0.16 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O d6 | h3 (+0.1) | c3 (+0.3) | 251,542 |
| 0.16 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 d6 d4 Be7 | dxe5 (+0.5) | d5 (+0.7) | 83,358 |
| 0.16 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 O-O Ba6 | d3 (+0.2) | Re1 (+0.4) | 88,464 |
| 0.16 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 Nf6 | Bg5 (+0.2) | Bd3 (+0.3) | 67,868 |
| 0.16 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 Nf6 | Bg5 (+0.2) | Bd3 (+0.3) | 127,900 |
| 0.16 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 Nc3 Bc5 | Bg5 (+0.2) | Bd3 (+0.3) | 48,603 |
| 0.16 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 | Nf6 (+0.3) | Qf6 (+0.2) | 257,806 |
| 0.16 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 O-O Bd7 d3 | Nf6 (+0.4) | a6 (+0.2) | 96,612 |
| 0.16 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 | d6 (+0.3) | Qf6 (+0.2) | 547,176 |
| 0.16 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Nc3 | d6 (+0.3) | Qf6 (+0.2) | 169,474 |
| 0.16 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 d3 a6 Nf3 | b5 (+0.1) | d5 (0.0) | 84,032 |
| 0.16 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bb5 g6 c3 | Bg7 (+0.3) | Nf6 (+0.2) | 208,802 |
| 0.16 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 c3 d5 exd5 Qxd5 Na3 | Bg4 (+0.3) | Nf6 (+0.2) | 76,000 |
| 0.16 | Sicilian Defense | 1800+ | e4 c5 Nc3 Nc6 f4 g6 Nf3 Bg7 d3 | e6 (0.0) | d6 (-0.2) | 92,992 |
| 0.16 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 O-O O-O h3 | c6 (+0.2) | h6 (+0.1) | 75,796 |
| 0.16 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 | Bf5 (+0.4) | Nf6 (+0.2) | 1,622,177 |
| 0.16 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 | Bf5 (+0.4) | Nf6 (+0.2) | 4,245,457 |
| 0.16 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 e6 Bd3 | Bxd3 (+0.3) | Nf6 (+0.1) | 90,160 |
| 0.16 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Be2 | e6 (+0.6) | Bf5 (+0.4) | 180,166 |
| 0.16 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Bg5 | e6 (+0.6) | h6 (+0.5) | 250,529 |
| 0.16 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 d3 | Bg4 (+0.5) | g6 (+0.3) | 95,192 |
| 0.16 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Nf3 Bb4 Bg5 | O-O (+0.4) | h6 (+0.2) | 158,871 |
| 0.16 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 Bxg3 hxg3 Nc6 Bd3 | Bd7 (+0.4) | Qe7 (+0.2) | 59,962 |
| 0.16 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 | Bd6 (+0.4) | h6 (+0.2) | 749,362 |
| 0.16 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bf4 | Bd6 (+0.2) | c5 (0.0) | 1,105,239 |
| 0.16 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 e3 e6 Bd3 | Be7 (+0.5) | d5 (+0.4) | 20,496 |
| 0.15 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 h6 | Nc3 (+0.1) | c3 (+0.3) | 1,249,590 |
| 0.15 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O | c3 (+0.1) | Nc3 (+0.3) | 654,635 |
| 0.15 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6 b3 f6 | exf6 (+0.1) | g3 (+0.2) | 4,747 |
| 0.15 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Nd5 c4 Nb6 | Bd3 (+0.3) | Be3 (+0.4) | 97,537 |
| 0.15 | King's Pawn Game | Under 1400 | e4 e5 d4 exd4 Qxd4 Nc6 Qa4 | Nf6 (-0.2) | Bc5 (-0.3) | 853,463 |
| 0.15 | King's Pawn Game | 1400–1800 | e4 e5 d4 exd4 Qxd4 Nc6 Qa4 | Nf6 (-0.2) | Bc5 (-0.3) | 969,505 |
| 0.15 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7 Nf3 | a6 (+0.2) | O-O (0.0) | 85,822 |
| 0.15 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 Nf3 Bg4 Be2 Nc6 h3 | Bh5 (0.0) | Bxf3 (-0.1) | 26,316 |
| 0.15 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 d3 e6 Bg5 | Be7 (0.0) | c5 (-0.1) | 56,897 |
| 0.15 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 Nf3 Nc6 Bb5 Bg4 h3 | Bh5 (+0.6) | Bxf3 (+0.4) | 24,370 |
| 0.15 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Nf6 Be2 | Bg4 (+0.5) | Bf5 (+0.4) | 78,017 |
| 0.15 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Bc4 Nf6 d3 | Bg4 (+0.4) | a6 (+0.3) | 342,531 |
| 0.15 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 cxd5 | exd5 (+0.2) | Nxd5 (+0.1) | 29,981 |
| 0.15 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 e3 Nf6 Bb5 | Bd7 (+0.5) | e6 (+0.3) | 627,470 |
| 0.15 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 Nf3 Nf6 Bb5 | Bd7 (+0.5) | e6 (+0.3) | 627,470 |
| 0.15 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 c4 | dxc4 (+0.6) | e5 (+0.5) | 1,354,505 |
| 0.15 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 cxd5 | exd5 (+0.2) | Nxd5 (+0.1) | 260,778 |
| 0.15 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 g3 | e6 (+0.2) | c5 (+0.1) | 2,660,936 |
| 0.15 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Bg5 | O-O (+0.1) | Bxc3+ (0.0) | 8,507 |
| 0.15 | Dutch Defense | Under 1400 | d4 f5 e3 Nf6 Nc3 | e6 (+0.2) | d5 (+0.1) | 32,349 |
| 0.15 | Dutch Defense | Under 1400 | d4 f5 Nc3 Nf6 e3 | e6 (+0.2) | d5 (+0.1) | 19,926 |
| 0.15 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 Bg5 Be7 e3 O-O Bd3 | b6 (+0.6) | d6 (+0.4) | 22,881 |
| 0.15 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Bg5 | O-O (+0.1) | Bxc3+ (0.0) | 65,226 |
| 0.15 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 g3 | Be7 (+0.5) | Bb4 (+0.3) | 74,245 |
| 0.15 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Nc3 | e6 (+0.2) | d5 (+0.1) | 40,982 |
| 0.15 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 Bg5 Be7 e3 O-O Bd3 | b6 (+0.6) | d6 (+0.4) | 34,431 |
| 0.15 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Bg5 | O-O (+0.1) | Bxc3+ (0.0) | 114,646 |
| 0.14 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 d6 d3 Bg4 | h3 (+0.4) | c3 (+0.6) | 616,755 |
| 0.14 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 | cxd4 (0.0) | e5 (+0.1) | 3,396,713 |
| 0.14 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 d6 d3 Bg4 | h3 (+0.4) | c3 (+0.6) | 756,047 |
| 0.14 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 | cxd4 (0.0) | e5 (+0.1) | 2,240,488 |
| 0.14 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Bd6 | Nf3 (+1.0) | Nc4 (+1.2) | 143,560 |
| 0.14 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 d3 c6 | Bc4 (+0.2) | Ba4 (+0.3) | 253,984 |
| 0.14 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 d6 | c3 (+0.5) | a4 (+0.6) | 309,808 |
| 0.14 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 d6 | c3 (+0.5) | a4 (+0.6) | 207,265 |
| 0.14 | Queen's Gambit | Under 1400 | d4 d5 c4 dxc4 e4 e6 Bxc4 Nf6 | Nc3 (+0.6) | e5 (+0.7) | 128,381 |
| 0.14 | Queen's Gambit | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 | e3 (+0.2) | cxd5 (+0.3) | 374,884 |
| 0.14 | Queen's Gambit | 1400–1800 | d4 d5 c4 Nf6 Nc3 e6 Bg5 Nbd7 | e3 (+0.2) | cxd5 (+0.3) | 374,884 |
| 0.14 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 | e3 (+0.2) | cxd5 (+0.3) | 594,361 |
| 0.14 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 O-O a4 | a6 (+0.2) | a5 (+0.1) | 76,100 |
| 0.14 | Sicilian Defense | 1400–1800 | e4 c5 c3 Nc6 d4 cxd4 cxd4 e6 d5 | Ne5 (+0.9) | exd5 (+0.7) | 214,482 |
| 0.14 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 Nc3 dxe4 Nxe4 Bf5 d3 | Bxe4 (+0.4) | e6 (+0.2) | 79,976 |
| 0.14 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 e6 Bc4 | Nf6 (+0.2) | Nd7 (+0.1) | 26,308 |
| 0.14 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 Nc3 dxe4 Nxe4 Bf5 d3 | Bxe4 (+0.4) | e6 (+0.2) | 64,594 |
| 0.14 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 d4 Nc6 Nf3 Bg4 c3 | O-O-O (-0.3) | e5 (-0.4) | 22,498 |
| 0.14 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 e6 Be3 | Be7 (+0.8) | Nbd7 (+0.7) | 93,615 |
| 0.14 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 e6 Be3 | Be7 (+0.8) | Nbd7 (+0.7) | 93,615 |
| 0.14 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Bf4 | Bb4 (+0.2) | c5 (0.0) | 241,525 |
| 0.14 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bf4 | Bb4 (+0.2) | c5 (0.0) | 959,922 |
| 0.14 | Queen's Pawn Game | 1400–1800 | d4 d5 Nc3 Nf6 Bf4 e6 a3 | Bd6 (0.0) | c5 (-0.2) | 196,749 |
| 0.14 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nf3 e6 e3 | Be7 (+0.4) | b6 (+0.3) | 47,492 |
| 0.14 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 e3 e6 Nf3 | Be7 (+0.4) | b6 (+0.3) | 78,382 |
| 0.14 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 e6 h3 | Be7 (+0.5) | b6 (+0.4) | 39,190 |
| 0.14 | Dutch Defense | 1400–1800 | d4 f5 Nf3 Nf6 e3 e6 c4 | Be7 (+0.4) | b6 (+0.3) | 50,887 |
| 0.14 | Dutch Defense | 1400–1800 | d4 f5 Nf3 Nf6 c4 e6 e3 | Be7 (+0.4) | b6 (+0.3) | 47,492 |
| 0.14 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Nf3 e6 c4 | Be7 (+0.4) | b6 (+0.3) | 50,887 |
| 0.14 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Bd3 e6 f4 | Be7 (+0.2) | g6 (0.0) | 26,205 |
| 0.14 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nf3 e6 e3 | Be7 (+0.4) | b6 (+0.3) | 46,960 |
| 0.14 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 c4 e6 e3 | Be7 (+0.4) | b6 (+0.3) | 46,960 |
| 0.14 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 g3 | g6 (+0.6) | e6 (+0.5) | 376,562 |
| 0.14 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 e3 e6 h3 | Be7 (+0.5) | b6 (+0.4) | 56,121 |
| 0.13 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 h6 O-O Nf6 d3 Bc5 Nc3 d6 | h3 (0.0) | Na4 (+0.1) | 670,867 |
| 0.13 | London System | Under 1400 | d4 d5 Bf4 Bf5 e3 e6 Nf3 Bb4+ | c3 (+0.2) | Nbd2 (+0.3) | 63,137 |
| 0.13 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 a6 | Nf3 (+0.5) | c4 (+0.6) | 691,683 |
| 0.13 | London System | 1800+ | d4 d5 Bf4 Nc6 e3 a6 | Nf3 (+0.5) | c4 (+0.6) | 177,482 |
| 0.13 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bc4 e6 d3 d5 exd5 exd5 Qe2+ | Be7 (-0.6) | Be6 (-0.7) | 16,523 |
| 0.13 | French Defense | Under 1400 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Nc3 | Bb4 (+0.1) | Bd6 (0.0) | 488,543 |
| 0.13 | French Defense | Under 1400 | e4 e6 Nf3 d5 exd5 exd5 Nc3 Nf6 d4 | Bb4 (+0.1) | Bd6 (0.0) | 333,099 |
| 0.13 | French Defense | Under 1400 | e4 e6 Nf3 d5 exd5 exd5 Nc3 Nf6 d3 | Bb4 (-0.2) | Bd6 (-0.3) | 43,438 |
| 0.13 | French Defense | Under 1400 | e4 e6 d4 d5 exd5 exd5 Nc3 Nf6 Nf3 | Bb4 (+0.1) | Bd6 (0.0) | 366,065 |
| 0.13 | French Defense | Under 1400 | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Nc3 | Bb4 (+0.1) | Bd6 (0.0) | 488,543 |
| 0.13 | French Defense | Under 1400 | e4 e6 Bc4 d5 exd5 exd5 Bb3 Nf6 d4 | Nc6 (-0.2) | Bd6 (-0.3) | 106,398 |
| 0.13 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 Nc3 | dxe4 (+0.4) | Bg4 (+0.2) | 1,504,513 |
| 0.13 | Caro-Kann Defense | Under 1400 | e4 c6 Nc3 d5 Nf3 | dxe4 (+0.4) | Bg4 (+0.2) | 490,760 |
| 0.13 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 Nc3 | dxe4 (+0.4) | Bg4 (+0.2) | 2,053,614 |
| 0.13 | Caro-Kann Defense | 1400–1800 | e4 c6 Nc3 d5 Nf3 | dxe4 (+0.4) | Bg4 (+0.2) | 900,995 |
| 0.13 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 Nc3 | dxe4 (+0.4) | Bg4 (+0.2) | 2,896,190 |
| 0.13 | Caro-Kann Defense | 1800+ | e4 c6 Nc3 d5 Nf3 | dxe4 (+0.4) | Bg4 (+0.2) | 2,255,365 |
| 0.13 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 d4 Nc6 Nf3 Bg4 Be3 | O-O-O (+0.2) | e5 (0.0) | 97,582 |
| 0.13 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 d4 Nc6 Nf3 Bg4 Be3 | O-O-O (+0.2) | e5 (0.0) | 86,693 |
| 0.13 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 Nf3 | Be7 (+0.1) | h6 (-0.1) | 87,164 |
| 0.13 | Dutch Defense | 1400–1800 | d4 f5 Nc3 Nf6 Bf4 e6 f3 | Bb4 (+0.1) | d5 (0.0) | 10,406 |
| 0.12 | London System | Under 1400 | d4 d5 Bf4 Bf5 e3 e6 | Nf3 (+0.1) | c4 (+0.2) | 1,167,179 |
| 0.12 | London System | 1400–1800 | d4 d5 Bf4 Bf5 e3 e6 | Nf3 (+0.1) | c4 (+0.2) | 2,172,083 |
| 0.12 | London System | 1800+ | d4 d5 Bf4 Bf5 e3 e6 | Nf3 (+0.1) | c4 (+0.2) | 1,130,618 |
| 0.12 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 b6 | cxd5 (+0.1) | h4 (+0.2) | 421,356 |
| 0.12 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Nc3 a6 Ba4 | b5 (+0.1) | Bc5 (0.0) | 423,265 |
| 0.12 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 a6 Ba4 | b5 (+0.1) | Bc5 (0.0) | 423,265 |
| 0.12 | Sicilian Defense | Under 1400 | e4 c5 Nc3 Nc6 f4 | e6 (0.0) | g6 (-0.1) | 210,612 |
| 0.12 | Sicilian Defense | 1400–1800 | e4 c5 Nc3 Nc6 f4 | e6 (0.0) | g6 (-0.1) | 1,233,292 |
| 0.12 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nf3 Nf6 Bc4 | Bc5 (0.0) | Nxe4 (-0.1) | 26,205 |
| 0.12 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 Nf3 c5 c4 | Nc6 (+0.1) | cxd4 (0.0) | 36,360 |
| 0.12 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6 h3 | g6 (+0.2) | e5 (+0.1) | 537,988 |
| 0.12 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 Bd3 Bg4 O-O | e6 (-0.2) | Bxf3 (-0.4) | 151,261 |
| 0.12 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 e3 | Bb4 (0.0) | Bd6 (-0.1) | 84,345 |
| 0.12 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 | Bxg3 (+0.3) | O-O (+0.2) | 350,503 |
| 0.12 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 Nf3 e6 e3 Bd6 Bg3 | Bxg3 (+0.3) | O-O (+0.2) | 350,503 |
| 0.12 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 e3 | Bb4 (0.0) | Bd6 (-0.1) | 210,791 |
| 0.12 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 e3 | Bb4 (0.0) | Bd6 (-0.1) | 210,791 |
| 0.12 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 Nf3 e6 Nbd2 | Bd6 (+0.2) | c5 (+0.1) | 246,557 |
| 0.12 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 Bf4 e6 Nbd2 | Bd6 (+0.2) | c5 (+0.1) | 246,557 |
| 0.12 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 Bf4 e6 Nbd2 | Bd6 (+0.2) | c5 (+0.1) | 342,356 |
| 0.12 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 Nf3 e6 Nbd2 | Bd6 (+0.2) | c5 (+0.1) | 342,356 |
| 0.12 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 Bf4 e6 Nbd2 | Be7 (+0.4) | b6 (+0.3) | 27,351 |
| 0.12 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 Nf3 e6 Nbd2 | Be7 (+0.4) | b6 (+0.3) | 27,351 |
| 0.11 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 d6 Ng5 Qf6 | O-O (+0.2) | Rf1 (+0.3) | 47,476 |
| 0.11 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 h6 O-O d6 | Nc3 (+0.4) | d4 (+0.6) | 269,952 |
| 0.11 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 d6 d3 h6 | Nc3 (+0.1) | a4 (+0.3) | 325,465 |
| 0.11 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 d6 d3 h6 | Nc3 (+0.1) | a4 (+0.3) | 415,985 |
| 0.11 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O d6 h3 Be6 | Bb3 (+0.1) | Nbd2 (+0.2) | 126,408 |
| 0.11 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 | O-O (0.0) | d4 (+0.1) | 2,166,087 |
| 0.11 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Bb7 | Re1 (+0.3) | d3 (+0.4) | 98,198 |
| 0.11 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6 b3 Qh4 | Bb2 (+0.1) | a3 (+0.2) | 8,014 |
| 0.11 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 c3 e6 d4 | cxd4 (+0.4) | d5 (+0.3) | 358,120 |
| 0.11 | Sicilian Defense | Under 1400 | e4 c5 Bc4 | Nc6 (0.0) | e6 (-0.1) | 14,367,675 |
| 0.11 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 c3 e6 d4 | cxd4 (+0.4) | d5 (+0.3) | 1,584,524 |
| 0.11 | French Defense | Under 1400 | e4 e6 Bc4 d5 exd5 exd5 Bb3 Nf6 Nc3 | c6 (-0.3) | d4 (-0.4) | 42,279 |
| 0.11 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 Bb5+ | Nc6 (+0.2) | Bd7 (+0.1) | 771,215 |
| 0.11 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 exd5 cxd5 Bb5+ | Nc6 (+0.2) | Bd7 (+0.1) | 1,366,913 |
| 0.11 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 Nc3 dxe4 Nxe4 Nf6 Ng3 | Bg4 (+0.3) | h5 (+0.2) | 327,276 |
| 0.11 | Caro-Kann Defense | 1800+ | e4 c6 Nc3 d5 Nf3 dxe4 Nxe4 Nf6 Ng3 | Bg4 (+0.3) | h5 (+0.2) | 327,276 |
| 0.11 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nf3 Nxd5 Bc4 | e6 (+0.4) | Bg4 (+0.3) | 135,507 |
| 0.11 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Bc4 Nxd5 Nf3 | e6 (+0.4) | Bg4 (+0.3) | 37,386 |
| 0.11 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 d3 | e6 (+0.1) | a6 (0.0) | 253,912 |
| 0.11 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 Bf4 | Bb4 (+0.3) | Bd6 (+0.2) | 56,912 |
| 0.11 | Queen's Pawn Game | Under 1400 | d4 d5 Nc3 Nf6 e3 | Nc6 (-0.1) | c5 (-0.2) | 831,999 |
| 0.11 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bf4 | Bb4 (+0.3) | Bd6 (+0.2) | 168,548 |
| 0.11 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nf3 Nf6 e3 | c5 (+0.2) | b6 (+0.1) | 742,320 |
| 0.11 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 e3 Nf6 Nf3 | c5 (+0.2) | b6 (+0.1) | 1,273,285 |
| 0.11 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 Bf4 | Bb4 (+0.3) | Bd6 (+0.2) | 168,548 |
| 0.11 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 e3 e6 c4 | c5 (+0.2) | b6 (+0.1) | 777,067 |
| 0.11 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 c4 e6 e3 | c5 (+0.2) | b6 (+0.1) | 742,320 |
| 0.11 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 Nf3 e6 c4 | c5 (+0.2) | b6 (+0.1) | 777,067 |
| 0.11 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 c4 e6 Nf3 | c5 (+0.2) | b6 (+0.1) | 1,273,285 |
| 0.11 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 e6 Nf3 Be7 c4 | O-O (+0.5) | b6 (+0.4) | 18,936 |
| 0.11 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 e6 Nf3 Be7 Be2 | O-O (+0.5) | b6 (+0.4) | 17,454 |
| 0.11 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 Nf3 e6 e3 Be7 c4 | O-O (+0.5) | b6 (+0.4) | 18,936 |
| 0.11 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 Nf3 e6 e3 Be7 Be2 | O-O (+0.5) | b6 (+0.4) | 17,454 |
| 0.11 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 g3 Bb4 Bg2 O-O Nh3 | d6 (+0.4) | Bxc3+ (+0.3) | 4,598 |
| 0.11 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 Bf4 e6 e3 Be7 c4 | O-O (+0.5) | b6 (+0.4) | 26,691 |
| 0.11 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 Bf4 e6 e3 Be7 Be2 | O-O (+0.5) | b6 (+0.4) | 22,882 |
| 0.11 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 e3 e6 Nf3 Be7 c4 | O-O (+0.5) | b6 (+0.4) | 26,691 |
| 0.11 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 e3 e6 Nf3 Be7 Be2 | O-O (+0.5) | b6 (+0.4) | 22,882 |
| 0.10 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 h6 O-O Nf6 d3 d6 | Nc3 (+0.2) | c3 (+0.3) | 182,139 |
| 0.10 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4 exd4 | d3 (+1.2) | O-O (+1.3) | 2,397,665 |
| 0.10 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 d3 Bb4+ | Bd2 (+0.5) | c3 (+0.6) | 31,676 |
| 0.10 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 c6 | Nf3 (+0.4) | c4 (+0.5) | 566,007 |
| 0.10 | London System | 1800+ | d4 d5 Bf4 e6 e3 Bd6 Bg3 Ne7 | Nf3 (+0.3) | c4 (+0.4) | 53,531 |
| 0.10 | London System | 1800+ | d4 d5 Bf4 c6 e3 Nf6 | Nf3 (+0.4) | c4 (+0.5) | 1,069,294 |
| 0.10 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 Nc3 Nf6 Bg5 | Be7 (-0.1) | Rb8 (-0.2) | 72,997 |
| 0.10 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 Nc3 Nf6 Bg5 | Be7 (-0.1) | Rb8 (-0.2) | 336,083 |
| 0.10 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Nc3 e6 d3 | d5 (-0.1) | Nf6 (-0.2) | 283,692 |
| 0.10 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 d3 a6 a3 | b5 (-0.1) | d5 (-0.2) | 213,973 |
| 0.10 | Sicilian Defense | 1400–1800 | e4 c5 Nc3 Nc6 Nf3 e6 d3 | d5 (-0.1) | Nf6 (-0.2) | 283,692 |
| 0.10 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 Nc3 Nf6 Bg5 | Be7 (-0.1) | Rb8 (-0.2) | 205,160 |
| 0.10 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Nc3 e6 d3 | d5 (-0.1) | Nf6 (-0.2) | 172,542 |
| 0.10 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Bd3 Nf6 Bg5 | Be7 (+0.1) | h6 (0.0) | 137,231 |
| 0.10 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 f3 | e6 (0.0) | Nf6 (-0.1) | 144,262 |
| 0.10 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 f3 | e6 (0.0) | Nf6 (-0.1) | 169,364 |
| 0.10 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 Nf3 Bg4 Be2 Nc6 c4 | Qe6 (-0.2) | Qf5 (-0.3) | 6,811 |
| 0.10 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Bc4 | e6 (+0.5) | a6 (+0.4) | 203,745 |
| 0.10 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 d4 | e6 (+0.5) | a6 (+0.4) | 67,728 |
| 0.10 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 Nf3 e6 Nc3 | Bd6 (0.0) | c5 (-0.1) | 137,247 |
| 0.10 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 Nc3 e6 Nf3 | Bd6 (0.0) | c5 (-0.1) | 168,879 |
| 0.10 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 e3 Nf6 c3 | Bg4 (+0.2) | e6 (+0.1) | 233,016 |
| 0.10 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 Nf3 Nf6 c3 | Bg4 (+0.2) | e6 (+0.1) | 233,016 |
| 0.10 | Queen's Pawn Game | Under 1400 | d4 d5 Nc3 Nf6 Bf4 e6 Nf3 | Bd6 (0.0) | c5 (-0.1) | 168,879 |
| 0.10 | Queen's Pawn Game | 1400–1800 | d4 d5 Nc3 Nf6 Bf4 e6 Nf3 | Bd6 (0.0) | c5 (-0.1) | 336,695 |
| 0.10 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Bg5 | e6 (+0.3) | Ne4 (+0.2) | 28,490 |
| 0.10 | Dutch Defense | Under 1400 | d4 f5 Nf3 Nf6 e3 e6 Nc3 | Bb4 (+0.3) | d5 (+0.2) | 15,464 |
| 0.10 | Dutch Defense | Under 1400 | d4 f5 Nf3 Nf6 Nc3 e6 e3 | Bb4 (+0.3) | d5 (+0.2) | 14,474 |
| 0.10 | Dutch Defense | Under 1400 | d4 f5 e3 Nf6 Nf3 e6 Nc3 | Bb4 (+0.3) | d5 (+0.2) | 15,464 |
| 0.10 | Dutch Defense | Under 1400 | d4 f5 Nc3 Nf6 Nf3 e6 e3 | Bb4 (+0.3) | d5 (+0.2) | 14,474 |
| 0.10 | Dutch Defense | 1400–1800 | d4 f5 Nf3 Nf6 e3 e6 Nc3 | Bb4 (+0.3) | d5 (+0.2) | 22,337 |
| 0.10 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 Nf3 e6 Nc3 | Bb4 (+0.3) | d5 (+0.2) | 22,337 |
| 0.09 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 h6 O-O Nf6 d3 Bc5 | Nc3 (+0.1) | c3 (+0.2) | 724,009 |
| 0.09 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 d3 a6 | Bc4 (+0.8) | Ba4 (+0.9) | 127,457 |
| 0.09 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Bc5 | c3 (+0.4) | Nxe5 (+0.5) | 915,649 |
| 0.09 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 Nf6 O-O d6 | Re1 (+0.5) | d4 (+0.6) | 736,087 |
| 0.09 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 Bc5 O-O Nf6 | c3 (+0.4) | Nxe5 (+0.5) | 683,902 |
| 0.09 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 Nge7 | O-O (+0.5) | Nc3 (+0.6) | 3,533,695 |
| 0.09 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 d6 d4 exd4 Nxd4 Bd7 Nxc6 bxc6 Bc4 Be7 | O-O (+0.5) | e5 (+0.5) | 15,290 |
| 0.09 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 Nf6 O-O d6 | Re1 (+0.5) | d4 (+0.6) | 710,905 |
| 0.09 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Bc5 | c3 (+0.4) | Nxe5 (+0.5) | 652,138 |
| 0.09 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 Bc5 O-O Nf6 | c3 (+0.4) | Nxe5 (+0.5) | 458,132 |
| 0.09 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 | c3 (0.0) | Nbd2 (+0.1) | 1,702,597 |
| 0.09 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 e6 Nf3 c5 | c3 (0.0) | Nbd2 (+0.1) | 2,035,044 |
| 0.09 | London System | 1800+ | d4 d5 Bf4 e6 e3 Nf6 Nf3 c5 | c3 (0.0) | Nbd2 (+0.1) | 2,035,044 |
| 0.09 | London System | 1800+ | d4 d5 Bf4 c6 e3 Qb6 | b3 (+0.3) | Qc1 (+0.3) | 136,437 |
| 0.09 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 Nc3 dxc4 | e4 (+0.2) | e3 (+0.3) | 394,633 |
| 0.09 | Queen's Gambit | 1400–1800 | d4 d5 c4 dxc4 Nc3 c6 | e4 (+0.2) | e3 (+0.3) | 773,338 |
| 0.09 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 Nc3 dxc4 | e4 (+0.2) | e3 (+0.3) | 778,235 |
| 0.09 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 O-O Nbd2 | d5 (+0.3) | a6 (+0.2) | 87,084 |
| 0.09 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 O-O Bd7 Nc3 | Nf6 (+0.6) | Be7 (+0.5) | 181,768 |
| 0.09 | King's Pawn Game | 1800+ | e4 e5 Nc3 Nc6 g3 | Nf6 (0.0) | a5 (0.0) | 474,903 |
| 0.09 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bb5 a6 Bc4 | b5 (-0.3) | Nf6 (-0.3) | 24,129 |
| 0.09 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 N1c3 | a6 (+0.4) | Nf6 (+0.3) | 330,093 |
| 0.09 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 c4 | a6 (+0.7) | Be7 (+0.6) | 82,437 |
| 0.09 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bc4 e6 Nc3 | a6 (+0.2) | Nf6 (+0.1) | 1,693,323 |
| 0.09 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Nc3 e6 Bc4 | a6 (+0.2) | Nf6 (+0.1) | 558,951 |
| 0.09 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 Nf3 a6 d4 | b5 (+0.2) | d5 (+0.1) | 474,681 |
| 0.09 | Sicilian Defense | 1400–1800 | e4 c5 Nc3 Nc6 Nf3 e6 Bc4 | a6 (+0.2) | Nf6 (+0.1) | 558,951 |
| 0.09 | Sicilian Defense | 1400–1800 | e4 c5 c3 Nc6 d4 | cxd4 (+0.3) | d5 (+0.2) | 3,070,244 |
| 0.09 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 N1c3 | a6 (+0.4) | Nf6 (+0.3) | 1,472,418 |
| 0.09 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 c4 | a6 (+0.7) | Be7 (+0.6) | 520,044 |
| 0.09 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bc4 e6 Nc3 | a6 (+0.2) | Nf6 (+0.1) | 823,998 |
| 0.09 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Nc3 e6 Bc4 | a6 (+0.2) | Nf6 (+0.1) | 301,597 |
| 0.09 | Sicilian Defense | 1800+ | e4 c5 c3 Nc6 d4 | cxd4 (+0.3) | d5 (+0.2) | 2,870,452 |
| 0.09 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 O-O O-O c3 | Bg4 (+0.1) | h6 (0.0) | 65,523 |
| 0.09 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 h3 | O-O (+0.1) | Nc6 (+0.1) | 64,553 |
| 0.09 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 h3 | O-O (+0.1) | Nc6 (+0.1) | 214,377 |
| 0.09 | French Defense | 1800+ | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 O-O O-O c3 | Bg4 (+0.1) | h6 (0.0) | 220,047 |
| 0.09 | French Defense | 1800+ | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 h3 | O-O (+0.1) | Nc6 (+0.1) | 214,377 |
| 0.09 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ | Nc6 (-0.2) | Bd7 (-0.3) | 1,587,914 |
| 0.09 | Caro-Kann Defense | Under 1400 | e4 c6 Nc3 d5 exd5 cxd5 Bb5+ | Nc6 (-0.1) | Bd7 (-0.2) | 249,588 |
| 0.09 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ | Nc6 (-0.2) | Bd7 (-0.3) | 1,928,705 |
| 0.09 | Caro-Kann Defense | 1400–1800 | e4 c6 Nc3 d5 exd5 cxd5 Bb5+ | Nc6 (-0.1) | Bd7 (-0.2) | 276,729 |
| 0.09 | Caro-Kann Defense | 1800+ | e4 c6 Nc3 d5 exd5 cxd5 Bb5+ | Nc6 (-0.1) | Bd7 (-0.2) | 107,871 |
| 0.09 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Be3 | e6 (+0.6) | c6 (+0.5) | 122,144 |
| 0.09 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 cxd5 exd5 Nc3 | Nf6 (+0.2) | c6 (+0.1) | 692,272 |
| 0.09 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 e3 Nf6 Bd3 | Bg4 (+0.1) | Nb4 (0.0) | 695,772 |
| 0.09 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 Nf3 Nf6 Bd3 | Bg4 (+0.1) | Nb4 (0.0) | 695,772 |
| 0.09 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 cxd5 exd5 Nc3 | Nf6 (+0.2) | c6 (+0.1) | 1,604,732 |
| 0.09 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 Bd3 Nc6 Nf3 | Bg4 (+0.1) | Nb4 (0.0) | 142,350 |
| 0.09 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 cxd5 exd5 Nc3 | Nf6 (+0.2) | c6 (+0.1) | 1,520,018 |
| 0.09 | Dutch Defense | Under 1400 | d4 f5 Bf4 | Nf6 (+0.5) | e6 (+0.4) | 976,684 |
| 0.09 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Qc2 | O-O (+0.3) | b6 (+0.2) | 2,026 |
| 0.09 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Qc2 | O-O (+0.3) | b6 (+0.2) | 16,324 |
| 0.09 | Dutch Defense | 1400–1800 | d4 f5 Bf4 | Nf6 (+0.5) | e6 (+0.4) | 1,684,809 |
| 0.09 | Dutch Defense | 1400–1800 | d4 f5 e3 Nf6 f4 | e6 (+0.2) | b6 (+0.1) | 42,144 |
| 0.09 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Qc2 | O-O (+0.3) | b6 (+0.2) | 46,217 |
| 0.09 | Dutch Defense | 1800+ | d4 f5 Bf4 | Nf6 (+0.5) | e6 (+0.4) | 1,224,080 |
| 0.08 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O O-O c3 h6 | h3 (+0.2) | Re1 (+0.3) | 149,856 |
| 0.08 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 d4 exd4 Nxd4 Bb7 | O-O (+0.2) | Nb3 (+0.2) | 99,732 |
| 0.08 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 Qf6 Qe2 bxc6 | Nc3 (+0.1) | h4 (+0.2) | 15,562 |
| 0.08 | London System | 1400–1800 | d4 d5 Bf4 c5 e3 Nc6 | c3 (0.0) | Nf3 (+0.1) | 575,532 |
| 0.08 | Queen's Gambit | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Nf3 Bb4 | Bd2 (+0.1) | Bg5 (+0.2) | 584,701 |
| 0.08 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 d3 | Bc5 (+0.2) | c6 (+0.1) | 6,000,572 |
| 0.08 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Bd3 | d6 (+0.3) | Qh4 (+0.2) | 322,291 |
| 0.08 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 d3 | Bc5 (+0.2) | c6 (+0.1) | 9,174,131 |
| 0.08 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 bxc6 Bd3 | d6 (+0.3) | Qh4 (+0.2) | 272,186 |
| 0.08 | King's Pawn Game | 1800+ | e4 e5 Bc4 Nf6 d3 | Bc5 (+0.2) | c6 (+0.1) | 2,941,070 |
| 0.08 | King's Pawn Game | 1800+ | e4 e5 Nc3 Nc6 Bc4 Nf6 d3 | Bc5 (+0.2) | Na5 (+0.1) | 1,733,253 |
| 0.08 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 d3 e6 a3 | Nf6 (-0.3) | d5 (-0.4) | 30,571 |
| 0.08 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 Nf3 | a6 (+0.1) | Nf6 (0.0) | 3,560,886 |
| 0.08 | Sicilian Defense | 1800+ | e4 c5 Bc4 e6 Nf3 | a6 (+0.1) | Nf6 (0.0) | 1,269,564 |
| 0.08 | French Defense | Under 1400 | e4 e6 Nf3 d5 e5 c5 c3 | Nc6 (+0.3) | d4 (+0.2) | 398,494 |
| 0.08 | French Defense | 1400–1800 | e4 e6 Nf3 d5 e5 c5 c3 | Nc6 (+0.3) | d4 (+0.2) | 1,311,410 |
| 0.08 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Bb5 | Qb6 (-0.2) | Nxd4 (-0.3) | 113,464 |
| 0.08 | French Defense | 1800+ | e4 e6 d4 d5 Nd2 Nf6 Bd3 | c5 (+0.4) | Nxe4 (+0.4) | 299,439 |
| 0.08 | French Defense | 1800+ | e4 e6 Nf3 d5 e5 c5 c3 | Nc6 (+0.3) | d4 (+0.2) | 733,820 |
| 0.08 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 | Nf6 (-0.2) | Bf5 (-0.3) | 2,047,268 |
| 0.08 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Nc6 Nc3 | Nf6 (-0.3) | d4 (-0.4) | 104,257 |
| 0.08 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 | Nf6 (-0.2) | Bf5 (-0.3) | 4,141,310 |
| 0.08 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Nc6 Nc3 | Nf6 (-0.3) | d4 (-0.4) | 103,746 |
| 0.08 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 d4 | Nc6 (+0.1) | e5 (0.0) | 285,654 |
| 0.08 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Be2 | Bg4 (+0.5) | c6 (+0.4) | 195,863 |
| 0.08 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nf3 Nf6 g3 | c5 (+0.4) | dxc4 (+0.3) | 126,607 |
| 0.08 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 e3 Bb4 Bd3 | c5 (+0.2) | dxc4 (+0.1) | 93,877 |
| 0.08 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bf4 | c6 (+0.2) | Bd6 (+0.2) | 247,014 |
| 0.08 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 Bf4 | c6 (+0.2) | Bd6 (+0.2) | 247,014 |
| 0.07 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 | O-O (+0.1) | c3 (+0.2) | 3,465,272 |
| 0.07 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 h6 d4 exd4 Nxd4 d6 | Nxc6 (+0.7) | O-O (+0.8) | 68,386 |
| 0.07 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 d4 exd4 Nxd4 Nf6 | Nxc6 (+0.4) | Nc3 (+0.5) | 39,228 |
| 0.07 | London System | Under 1400 | d4 d5 Bf4 e6 e3 c5 | c3 (+0.1) | Nf3 (+0.1) | 645,803 |
| 0.07 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 a6 | Bd3 (+0.4) | c4 (+0.4) | 218,754 |
| 0.07 | London System | 1400–1800 | d4 d5 Bf4 e6 e3 c5 | c3 (+0.1) | Nf3 (+0.1) | 1,570,246 |
| 0.07 | London System | 1400–1800 | d4 d5 Bf4 c5 e3 e6 | c3 (+0.1) | Nf3 (+0.1) | 139,772 |
| 0.07 | London System | 1800+ | d4 d5 Bf4 e6 e3 c5 | c3 (+0.1) | Nf3 (+0.1) | 1,015,517 |
| 0.07 | King's Pawn Game | Under 1400 | e4 e5 d4 exd4 Qxd4 Nc6 Qd3 | Nf6 (-0.1) | d5 (-0.1) | 610,007 |
| 0.07 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Bc4 d6 c3 | Nf6 (-0.1) | dxc3 (-0.1) | 258,426 |
| 0.07 | King's Pawn Game | 1400–1800 | e4 e5 d4 exd4 Qxd4 Nc6 Qd3 | Nf6 (-0.1) | d5 (-0.1) | 408,147 |
| 0.07 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 Qf3 e6 d3 | Nf6 (-0.7) | d5 (-0.8) | 123,266 |
| 0.07 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 d3 e6 c3 | Nf6 (-0.2) | d5 (-0.3) | 45,199 |
| 0.07 | Sicilian Defense | Under 1400 | e4 c5 Nc3 Nc6 Bc4 | e6 (0.0) | a6 (-0.1) | 509,306 |
| 0.07 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bc4 e6 O-O d5 exd5 exd5 Bb5 | Nf6 (+0.1) | Bd6 (+0.1) | 237,538 |
| 0.07 | Sicilian Defense | 1400–1800 | e4 c5 Nc3 Nc6 Bc4 | e6 (0.0) | a6 (-0.1) | 998,544 |
| 0.07 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bc4 e6 O-O | Nf6 (+0.1) | d5 (0.0) | 1,505,985 |
| 0.07 | Sicilian Defense | 1800+ | e4 c5 Nc3 Nc6 Bc4 | e6 (0.0) | a6 (-0.1) | 970,406 |
| 0.07 | French Defense | Under 1400 | e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 Bb5 | c6 (0.0) | c5 (0.0) | 28,532 |
| 0.07 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 c3 | O-O (+0.1) | Qe7+ (0.0) | 58,716 |
| 0.07 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 Bd6 c3 | O-O (+0.1) | Qe7+ (0.0) | 159,948 |
| 0.07 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Bd3 Nf6 h3 | Bd6 (+0.2) | c5 (+0.1) | 290,394 |
| 0.07 | French Defense | 1800+ | e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6 Ngf3 | Qb6 (+0.5) | cxd4 (+0.5) | 194,799 |
| 0.07 | French Defense | 1800+ | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 Bd6 c3 | O-O (+0.1) | Qe7+ (0.0) | 159,948 |
| 0.07 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 | e6 (+0.8) | g6 (+0.7) | 857,057 |
| 0.07 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 | e6 (+0.8) | g6 (+0.7) | 1,139,476 |
| 0.07 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Bc4 Bg4 O-O | e6 (+0.4) | Qf5 (+0.3) | 121,996 |
| 0.07 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 e3 | Bb4 (+0.2) | Be7 (+0.1) | 502,280 |
| 0.07 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 e3 Nf6 Nc3 | Bb4 (+0.2) | Be7 (+0.1) | 451,411 |
| 0.07 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 e3 Nf6 c4 | Bg4 (+0.6) | e6 (+0.5) | 462,936 |
| 0.07 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 Bf4 | Bf5 (+0.4) | Bg4 (+0.4) | 2,611,368 |
| 0.07 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 Nf3 Nf6 c4 | Bg4 (+0.6) | e6 (+0.5) | 462,936 |
| 0.07 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 Nf3 O-O cxd5 | exd5 (+0.2) | Nxd5 (+0.1) | 41,964 |
| 0.07 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 e3 | Bb4 (+0.2) | Be7 (+0.1) | 1,650,453 |
| 0.07 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 e3 Nf6 Nc3 | Bb4 (+0.2) | Be7 (+0.1) | 1,064,093 |
| 0.07 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 c4 e6 Nc3 | Bb4 (+0.2) | Be7 (+0.1) | 1,064,093 |
| 0.07 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O e3 b6 Bd3 | Bb7 (+0.4) | c5 (+0.3) | 48,708 |
| 0.07 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 e3 | e6 (+0.5) | d6 (+0.4) | 276,390 |
| 0.07 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Nf3 e6 Bg5 | Be7 (+0.3) | Bb4+ (+0.2) | 17,446 |
| 0.07 | Dutch Defense | Under 1400 | d4 f5 Nf3 | Nf6 (+0.5) | e6 (+0.5) | 616,112 |
| 0.07 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nf3 e6 Bg5 | Be7 (+0.3) | Bb4+ (+0.2) | 81,912 |
| 0.07 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 | e6 (+0.5) | d6 (+0.4) | 664,182 |
| 0.07 | Dutch Defense | 1400–1800 | d4 f5 Nf3 | Nf6 (+0.5) | e6 (+0.5) | 1,217,757 |
| 0.07 | Dutch Defense | 1400–1800 | d4 f5 Nf3 Nf6 c4 e6 Bg5 | Be7 (+0.3) | Bb4+ (+0.2) | 81,912 |
| 0.07 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nf3 e6 Bg5 | Be7 (+0.3) | Bb4+ (+0.2) | 87,045 |
| 0.07 | Dutch Defense | 1800+ | d4 f5 Nf3 | Nf6 (+0.5) | e6 (+0.5) | 1,826,152 |
| 0.07 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 c4 e6 Bg5 | Be7 (+0.3) | Bb4+ (+0.2) | 87,045 |
| 0.07 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 Bg5 e6 c4 | Be7 (+0.3) | Bb4+ (+0.2) | 14,313 |
| 0.07 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 e3 | e6 (+0.5) | d6 (+0.4) | 594,163 |
| 0.06 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Bc5 | d3 (+0.2) | O-O (+0.2) | 21,256,200 |
| 0.06 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 d4 Nf6 | dxe5 (+0.2) | Nc3 (+0.2) | 69,772 |
| 0.06 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 c5 | Qe5+ (+1.8) | Qe3 (+1.8) | 1,331,430 |
| 0.06 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 c5 | Qe5+ (+1.8) | Qe3 (+1.8) | 1,841,257 |
| 0.06 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 Nc3 d5 | exd5 (0.0) | Bf4 (+0.1) | 52,797 |
| 0.06 | Queen's Gambit | Under 1400 | d4 d5 c4 dxc4 e4 b5 Nc3 a6 | a4 (-0.1) | Nf3 (-0.1) | 173,906 |
| 0.06 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 | O-O (+0.2) | a6 (+0.2) | 632,198 |
| 0.06 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 | O-O (+0.2) | a6 (+0.2) | 2,003,963 |
| 0.06 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 c3 | O-O (+0.2) | a6 (+0.2) | 1,464,536 |
| 0.06 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 Nc3 | Bg4 (+0.2) | Na5 (+0.1) | 64,858 |
| 0.06 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 | a6 (+0.3) | Nf6 (+0.2) | 33,302,916 |
| 0.06 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 c3 | d5 (-0.1) | dxc3 (-0.2) | 1,721,356 |
| 0.06 | King's Pawn Game | 1800+ | e4 e5 d4 Nc6 c3 | exd4 (+0.1) | d5 (0.0) | 247,738 |
| 0.06 | Sicilian Defense | Under 1400 | e4 c5 d4 cxd4 Qxd4 Nc6 Qd1 | e5 (+0.1) | Nf6 (0.0) | 1,663,545 |
| 0.06 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 exd5 cxd5 Nf3 | Nc6 (+0.2) | Nf6 (+0.2) | 838,925 |
| 0.06 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 d4 | Nc6 (+0.2) | Nf6 (+0.2) | 3,236,307 |
| 0.06 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 Nf3 | Bg4 (-0.2) | Nc6 (-0.3) | 176,406 |
| 0.06 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 exd5 cxd5 Nf3 | Nc6 (+0.2) | Nf6 (+0.2) | 2,876,836 |
| 0.06 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 exd5 cxd5 d4 | Nc6 (+0.2) | Nf6 (+0.2) | 11,034,210 |
| 0.06 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 Nf3 | Bg4 (-0.2) | Nc6 (-0.3) | 327,630 |
| 0.06 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 h3 | Bf5 (-0.2) | Nc6 (-0.3) | 90,398 |
| 0.06 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 Nf3 | Nc6 (+0.2) | Nf6 (+0.2) | 3,720,716 |
| 0.06 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 exd5 cxd5 d4 | Nc6 (+0.2) | Nf6 (+0.2) | 8,901,876 |
| 0.06 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 d3 e6 Nge2 | Be7 (0.0) | a6 (-0.1) | 10,414 |
| 0.06 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Bc4 Bg4 h3 | Bh5 (+0.6) | Bxf3 (+0.6) | 108,004 |
| 0.06 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nc6 Nc3 Qd7 h3 | Bh5 (+0.1) | Bxf3 (+0.1) | 7,841 |
| 0.06 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nf3 Nf6 e3 | Bb4+ (+0.1) | b6 (+0.1) | 240,838 |
| 0.06 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 e3 Nf6 Nf3 | Bb4+ (+0.1) | b6 (+0.1) | 444,848 |
| 0.06 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 Bxg3 hxg3 Nc6 c3 | Bd7 (+0.5) | Qd6 (+0.4) | 44,830 |
| 0.06 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 g3 | Nf6 (+0.3) | Bf5 (+0.3) | 750,602 |
| 0.06 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 c4 dxc4 Bxc4 Nf6 Nf3 | e6 (+1.0) | a6 (+0.9) | 263,852 |
| 0.06 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 e3 e6 Be2 | c5 (+0.1) | Nbd7 (+0.1) | 428,052 |
| 0.06 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 Nf3 e6 Be2 | c5 (+0.1) | Nbd7 (+0.1) | 428,052 |
| 0.06 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 e3 e6 Be2 | c5 (+0.1) | Nbd7 (+0.1) | 426,146 |
| 0.06 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Bd2 | O-O (+0.4) | b6 (+0.3) | 13,461 |
| 0.06 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Bd2 | O-O (+0.4) | b6 (+0.3) | 55,298 |
| 0.06 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 Nf3 Bb4 Bd2 | O-O (+0.4) | b6 (+0.3) | 101,744 |
| 0.05 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 | Ng5 (+0.1) | d3 (+0.2) | 29,180,945 |
| 0.05 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nf6 | Ng5 (+0.1) | d3 (+0.2) | 32,332,036 |
| 0.05 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 | e5 (0.0) | Bd3 (+0.1) | 794,925 |
| 0.05 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 | e5 (0.0) | Bd3 (+0.1) | 1,235,220 |
| 0.05 | Queen's Gambit | 1800+ | d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Nbd7 | e3 (+0.2) | cxd5 (+0.2) | 912,531 |
| 0.05 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O | O-O (+0.2) | d6 (+0.1) | 1,409,740 |
| 0.05 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 | bxc6 (+0.4) | Qf6 (+0.3) | 1,173,212 |
| 0.05 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 d3 Bc5 Nf3 | d6 (+0.2) | O-O (+0.1) | 590,791 |
| 0.05 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 Nc3 | Bc5 (0.0) | Nc6 (0.0) | 3,773,088 |
| 0.05 | King's Pawn Game | Under 1400 | e4 e5 Nc3 Nf6 Bc4 | Bc5 (0.0) | Nc6 (0.0) | 1,896,263 |
| 0.05 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 | Bxd2+ (+0.1) | Nxe4 (0.0) | 920,988 |
| 0.05 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 O-O | O-O (+0.2) | d6 (+0.1) | 1,952,334 |
| 0.05 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 | O-O (+0.2) | d6 (+0.1) | 2,024,692 |
| 0.05 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 | bxc6 (+0.4) | Qf6 (+0.3) | 2,637,874 |
| 0.05 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 d3 Bc5 Nf3 | d6 (+0.2) | O-O (+0.1) | 924,701 |
| 0.05 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 Nc3 | Bc5 (0.0) | Nc6 (0.0) | 4,435,062 |
| 0.05 | King's Pawn Game | 1400–1800 | e4 e5 f4 d5 Nf3 | dxe4 (-0.1) | exf4 (-0.2) | 537,325 |
| 0.05 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2 | Bxd2+ (+0.1) | Nxe4 (0.0) | 551,375 |
| 0.05 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 d3 | Bd6 (0.0) | f6 (-0.1) | 232,479 |
| 0.05 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Nxc6 | bxc6 (+0.4) | Qf6 (+0.3) | 1,403,030 |
| 0.05 | King's Pawn Game | 1800+ | e4 e5 Bc4 Nf6 d3 Bc5 Nf3 | d6 (+0.2) | O-O (+0.1) | 329,709 |
| 0.05 | King's Pawn Game | 1800+ | e4 e5 Bc4 Nf6 Nc3 | Bc5 (0.0) | Nc6 (0.0) | 1,652,191 |
| 0.05 | Sicilian Defense | Under 1400 | e4 c5 Nc3 Nc6 d3 | e6 (0.0) | Nf6 (0.0) | 185,755 |
| 0.05 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 c4 | Nf6 (-0.2) | Bc5 (-0.3) | 114,074 |
| 0.05 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 Nf3 a6 a4 | Nc6 (-0.1) | d5 (-0.2) | 418,524 |
| 0.05 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nxc6 bxc6 c4 | Nf6 (-0.2) | Bc5 (-0.3) | 224,887 |
| 0.05 | French Defense | Under 1400 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bg5 | Be7 (+0.1) | Be6 (+0.1) | 207,210 |
| 0.05 | French Defense | Under 1400 | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bg5 | Be7 (+0.1) | Be6 (+0.1) | 207,210 |
| 0.05 | French Defense | 1400–1800 | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bg5 | Be7 (+0.1) | Be6 (+0.1) | 974,712 |
| 0.05 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bg5 | Be7 (+0.1) | Be6 (+0.1) | 974,712 |
| 0.05 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bg5 | Be7 (+0.1) | Be6 (+0.1) | 631,067 |
| 0.05 | French Defense | 1800+ | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bg5 | Be7 (+0.1) | Be6 (+0.1) | 631,067 |
| 0.05 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 e5 Bg4 Be2 | e6 (+0.3) | c5 (+0.3) | 201,362 |
| 0.05 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 e6 c3 | Nf6 (+0.1) | Nd7 (+0.1) | 23,060 |
| 0.05 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 e5 Bg4 Be2 | e6 (+0.3) | c5 (+0.3) | 401,510 |
| 0.05 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 Ne2 | Nf6 (+0.1) | Nb4 (+0.1) | 115,671 |
| 0.05 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6 Bc4 | Bd6 (+0.3) | Nd7 (+0.2) | 334,057 |
| 0.05 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nd2 dxe4 Nxe4 Nf6 Nxf6+ exf6 Bc4 | Bd6 (+0.3) | Nd7 (+0.2) | 334,057 |
| 0.05 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 e5 Bg4 Be2 | e6 (+0.3) | c5 (+0.3) | 157,237 |
| 0.05 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Bc4 Nxd5 Qf3 | e6 (0.0) | Nf6 (-0.1) | 59,218 |
| 0.05 | Scandinavian Defense | Under 1400 | e4 d5 e5 d4 Nf3 Nc6 Bb5 Bd7 c3 | e6 (+0.2) | a6 (+0.2) | 8,915 |
| 0.05 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 | Qxd5 (+0.7) | Nf6 (+0.6) | 82,012,913 |
| 0.05 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 d3 Be7 h3 | O-O (0.0) | c5 (0.0) | 6,327 |
| 0.05 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 e6 Be2 | Be7 (+0.6) | Nc6 (+0.6) | 91,045 |
| 0.05 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 e6 Be2 | Be7 (+0.6) | Nc6 (+0.6) | 91,045 |
| 0.05 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Bf4 | e6 (+0.6) | c6 (+0.6) | 115,277 |
| 0.05 | Scandinavian Defense | 1800+ | e4 d5 exd5 | Qxd5 (+0.7) | Nf6 (+0.6) | 58,114,065 |
| 0.05 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Nf3 Nf6 Bc4 | Bg4 (+0.7) | Bf5 (+0.7) | 256,785 |
| 0.05 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Bc4 Nf6 Nf3 | Bg4 (+0.7) | Bf5 (+0.7) | 129,047 |
| 0.05 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Nf3 Bb4 e3 | O-O (+0.2) | c5 (+0.1) | 82,583 |
| 0.05 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 e3 Bb4 Nf3 | O-O (+0.2) | c5 (+0.1) | 327,676 |
| 0.05 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 e3 e6 a3 | c5 (+0.1) | b6 (+0.1) | 230,496 |
| 0.05 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 Nf3 e6 a3 | c5 (+0.1) | b6 (+0.1) | 230,496 |
| 0.05 | Queen's Pawn Game | 1400–1800 | d4 d5 Nc3 Nf6 e4 | dxe4 (-0.6) | Nxe4 (-0.6) | 718,845 |
| 0.05 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Bd6 Nf3 | O-O (+0.4) | h6 (+0.3) | 14,007 |
| 0.05 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 g3 Bb4 Qc2 | O-O (+0.4) | Bxc3+ (+0.3) | 8,080 |
| 0.04 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 h6 O-O Nf6 d3 Bc5 Nc3 O-O | Be3 (+0.1) | h3 (+0.1) | 700,736 |
| 0.04 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 O-O O-O c3 d6 | h3 (+0.2) | Nbd2 (+0.2) | 235,458 |
| 0.04 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 O-O O-O b6 | Nxc6 (+0.3) | Re1 (+0.3) | 6,853 |
| 0.04 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 | Bd3 (+0.2) | c4 (+0.3) | 734,075 |
| 0.04 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 e6 Nf3 Be7 | Bd3 (+0.2) | c4 (+0.3) | 842,058 |
| 0.04 | London System | 1800+ | d4 d5 Bf4 e6 e3 Nf6 Nf3 Be7 | Bd3 (+0.2) | c4 (+0.3) | 842,058 |
| 0.04 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 | Nf6 (+0.2) | Bc5 (+0.1) | 79,924,883 |
| 0.04 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 Bxc6 dxc6 Nc3 | Bd6 (0.0) | Bb4 (0.0) | 320,311 |
| 0.04 | King's Pawn Game | 1400–1800 | e4 e5 Nc3 | Nc6 (+0.1) | Nf6 (+0.1) | 32,118,108 |
| 0.04 | King's Pawn Game | 1800+ | e4 e5 Nc3 | Nc6 (+0.1) | Nf6 (+0.1) | 15,401,488 |
| 0.04 | Sicilian Defense | 1800+ | e4 c5 c3 Nc6 d4 cxd4 cxd4 d5 Nc3 | e6 (+0.3) | Nf6 (+0.3) | 80,755 |
| 0.04 | French Defense | 1800+ | e4 e6 Nf3 d5 Nc3 | Nf6 (+0.1) | d4 (0.0) | 1,749,084 |
| 0.04 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 Bb5 | Bg4 (+0.2) | e6 (+0.2) | 472,856 |
| 0.04 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 Bb5+ Nc6 d4 | Bg4 (+0.2) | e6 (+0.2) | 45,182 |
| 0.04 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bb5 | Bg4 (+0.2) | e6 (+0.2) | 1,313,000 |
| 0.04 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 Bb5 | Bg4 (+0.2) | e6 (+0.2) | 1,313,000 |
| 0.04 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 Bb5 | Bg4 (+0.2) | e6 (+0.2) | 999,894 |
| 0.04 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 Bb5 | Bg4 (+0.2) | e6 (+0.2) | 999,894 |
| 0.04 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 e6 Bd3 | Be7 (+0.8) | c5 (+0.8) | 189,101 |
| 0.04 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 e6 Bd3 | Be7 (+0.8) | c5 (+0.8) | 189,101 |
| 0.04 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 | c6 (+0.8) | Nf6 (+0.7) | 4,236,846 |
| 0.04 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Bd3 Bd6 Bg3 | Nc6 (+0.1) | c5 (+0.1) | 76,053 |
| 0.04 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg5 | h6 (+0.1) | c5 (0.0) | 132,540 |
| 0.04 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 Nf3 e6 e3 Bd6 Bg5 | h6 (+0.1) | c5 (0.0) | 132,540 |
| 0.04 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 Bf4 e6 e3 Bd6 Bg5 | h6 (+0.1) | c5 (0.0) | 132,540 |
| 0.04 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 Bf4 e6 e3 Bd6 Bg5 | h6 (+0.1) | c5 (0.0) | 287,879 |
| 0.04 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg5 | h6 (+0.1) | c5 (0.0) | 287,879 |
| 0.04 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 Nf3 e6 e3 Bd6 Bg5 | h6 (+0.1) | c5 (0.0) | 287,879 |
| 0.04 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 e3 e6 Bd3 | b6 (+0.4) | d5 (+0.4) | 5,187 |
| 0.04 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 g3 Bb4 Bg2 O-O Qc2 | d6 (+0.4) | Ne4 (+0.4) | 4,150 |
| 0.03 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 d6 d3 Be6 | Bxe6 (+0.3) | Nc3 (+0.3) | 415,779 |
| 0.03 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 | c3 (+0.2) | O-O (+0.2) | 36,960,726 |
| 0.03 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 d6 d3 Be6 | Bxe6 (+0.3) | Nc3 (+0.3) | 290,146 |
| 0.03 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 | c3 (+0.2) | O-O (+0.2) | 20,134,630 |
| 0.03 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4 | Ng4 (-0.5) | Nf3 (-0.5) | 574,028 |
| 0.03 | King's Pawn Game | Under 1400 | e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 c3 | Bg7 (-0.9) | Na5 (-0.9) | 1,563,912 |
| 0.03 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 Nc3 Bc5 h3 | O-O (+0.1) | d6 (+0.1) | 348,277 |
| 0.03 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 | d6 (+0.2) | a6 (+0.2) | 1,480,601 |
| 0.03 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 c3 | d6 (+0.2) | a6 (+0.2) | 1,439,314 |
| 0.03 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 c3 | e6 (-0.1) | Nf6 (-0.1) | 422,540 |
| 0.03 | Sicilian Defense | 1400–1800 | e4 c5 c3 | Nc6 (+0.2) | Nf6 (+0.2) | 11,354,984 |
| 0.03 | Sicilian Defense | 1800+ | e4 c5 c3 | Nc6 (+0.2) | Nf6 (+0.2) | 14,778,584 |
| 0.03 | French Defense | Under 1400 | e4 e6 Nc3 d5 e5 | c5 (-0.5) | d4 (-0.5) | 261,957 |
| 0.03 | French Defense | 1400–1800 | e4 e6 Nc3 d5 e5 | c5 (-0.5) | d4 (-0.5) | 274,849 |
| 0.03 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6 Be3 | Bd6 (+0.3) | Qb6 (+0.3) | 139,798 |
| 0.03 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 Nd2 dxe4 Nxe4 Nf6 Nxf6+ exf6 Be3 | Bd6 (+0.3) | Qb6 (+0.3) | 139,798 |
| 0.03 | Scandinavian Defense | Under 1400 | e4 d5 e5 | d4 (0.0) | c5 (0.0) | 17,035,295 |
| 0.03 | Scandinavian Defense | Under 1400 | e4 d5 Nc3 d4 Nd5 e6 Nf4 e5 Nd3 | Nc6 (-1.0) | Bd6 (-1.1) | 39,286 |
| 0.03 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 d3 e6 h3 | Be7 (+0.1) | c5 (+0.1) | 11,646 |
| 0.03 | Scandinavian Defense | 1400–1800 | e4 d5 e5 | d4 (0.0) | c5 (0.0) | 16,111,166 |
| 0.03 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 Nf3 | O-O (+0.2) | h6 (+0.2) | 173,493 |
| 0.03 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 cxd5 exd5 e3 | Nf6 (-0.1) | Bd6 (-0.2) | 125,423 |
| 0.03 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 Nf3 | O-O (+0.2) | h6 (+0.2) | 1,059,886 |
| 0.03 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bg5 | O-O (+0.2) | h6 (+0.2) | 381,698 |
| 0.03 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nf3 Nf6 Nc3 Be7 Bg5 | O-O (+0.2) | h6 (+0.2) | 381,698 |
| 0.03 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 cxd5 exd5 e3 | Nf6 (-0.1) | Bd6 (-0.2) | 180,199 |
| 0.03 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 cxd5 exd5 Bf4 | Nf6 (+0.1) | c6 (+0.1) | 136,062 |
| 0.03 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 Nf3 | O-O (+0.2) | h6 (+0.2) | 1,067,838 |
| 0.03 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bg5 | O-O (+0.2) | h6 (+0.2) | 1,685,399 |
| 0.03 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 g3 | O-O (+0.2) | dxc4 (+0.1) | 276,672 |
| 0.03 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nf3 Nf6 Nc3 Be7 Bg5 | O-O (+0.2) | h6 (+0.2) | 1,685,399 |
| 0.03 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nf3 Nf6 Nc3 Be7 g3 | O-O (+0.2) | dxc4 (+0.1) | 276,672 |
| 0.03 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 c4 e6 Nc3 Be7 Bg5 | O-O (+0.2) | h6 (+0.2) | 1,685,399 |
| 0.03 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 c4 e6 Nc3 Be7 g3 | O-O (+0.2) | dxc4 (+0.1) | 276,672 |
| 0.03 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 | O-O (+0.6) | Nh5 (+0.5) | 51,081 |
| 0.03 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 Nf3 e6 e3 Be7 Bd3 | O-O (+0.6) | Nh5 (+0.5) | 51,081 |
| 0.03 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 g3 Bb4 Bg2 | O-O (+0.3) | Bxc3+ (+0.3) | 79,976 |
| 0.03 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 Bf4 e6 e3 Be7 Bd3 | O-O (+0.6) | Nh5 (+0.5) | 43,610 |
| 0.03 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 e3 e6 Nf3 Be7 Bd3 | O-O (+0.6) | Nh5 (+0.5) | 43,610 |
| 0.02 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O O-O | e5 (+0.8) | Bc4 (+0.8) | 65,256 |
| 0.02 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O O-O | e5 (+0.8) | Bc4 (+0.8) | 237,742 |
| 0.02 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 O-O O-O Bb6 | Na3 (+0.3) | a4 (+0.3) | 27,759 |
| 0.02 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Nf6 Bg5 Be7 O-O-O O-O | e5 (+0.8) | Bc4 (+0.8) | 137,874 |
| 0.02 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 e6 | Nf3 (+0.4) | c4 (+0.5) | 895,082 |
| 0.02 | London System | Under 1400 | d4 d5 Bf4 e6 e3 Nc6 | Nf3 (+0.4) | c4 (+0.5) | 497,126 |
| 0.02 | London System | Under 1400 | d4 d5 Bf4 Bf5 e3 e6 Nf3 Nf6 | Bd3 (+0.1) | Nbd2 (+0.2) | 235,659 |
| 0.02 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 Bf5 Nf3 e6 | Bd3 (+0.1) | Nbd2 (+0.2) | 1,586,601 |
| 0.02 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 g6 | Nf3 (+0.2) | h3 (+0.2) | 506,286 |
| 0.02 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 Nb4 | Na3 (+0.4) | Bb5+ (+0.4) | 320,206 |
| 0.02 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 e6 | Nf3 (+0.4) | c4 (+0.5) | 750,049 |
| 0.02 | London System | 1400–1800 | d4 d5 Bf4 e6 e3 Nc6 | Nf3 (+0.4) | c4 (+0.5) | 473,427 |
| 0.02 | London System | 1400–1800 | d4 d5 Bf4 Bf5 e3 e6 Nf3 Nf6 | Bd3 (+0.1) | Nbd2 (+0.2) | 478,703 |
| 0.02 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 c5 c3 e6 | Nf3 (0.0) | Nd2 (0.0) | 107,501 |
| 0.02 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 Bf5 Nf3 e6 | Bd3 (+0.1) | Nbd2 (+0.2) | 1,585,480 |
| 0.02 | London System | 1800+ | d4 d5 Bf4 Bf5 e3 e6 Nf3 Nf6 | Bd3 (+0.1) | Nbd2 (+0.2) | 291,299 |
| 0.02 | London System | 1800+ | d4 d5 Bf4 Bf5 e3 e6 Nf3 c6 | Bd3 (+0.1) | c4 (+0.2) | 67,558 |
| 0.02 | London System | 1800+ | d4 d5 Bf4 Nc6 e3 e6 | Nf3 (+0.4) | c4 (+0.5) | 171,972 |
| 0.02 | King's Pawn Game | Under 1400 | e4 e5 Nc3 Nf6 d3 | Nc6 (-0.1) | d5 (-0.1) | 888,892 |
| 0.02 | King's Pawn Game | 1400–1800 | e4 e5 Nc3 Nc6 d3 | Nf6 (-0.1) | Bb4 (-0.1) | 752,839 |
| 0.02 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bc4 e6 d4 cxd4 c3 | dxc3 (-0.3) | d5 (-0.3) | 90,826 |
| 0.02 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 O-O d5 Re1 | e6 (+0.8) | Bg4 (+0.8) | 11,746 |
| 0.02 | Sicilian Defense | 1400–1800 | e4 c5 d4 cxd4 Qxd4 Nc6 Qd3 | Nf6 (+0.1) | g6 (0.0) | 301,403 |
| 0.02 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 c3 d5 exd5 Qxd5 d4 | Bg4 (+0.2) | Nf6 (+0.2) | 634,042 |
| 0.02 | French Defense | Under 1400 | e4 e6 Bc4 d5 exd5 exd5 Bb3 Nf6 Nf3 | Bd6 (-0.3) | Qe7+ (-0.3) | 138,279 |
| 0.02 | French Defense | 1400–1800 | e4 e6 Bc4 d5 exd5 exd5 Bb3 Nf6 Nf3 | Bd6 (-0.3) | Qe7+ (-0.3) | 308,263 |
| 0.02 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 Bb5+ Nc6 O-O | Bg4 (+0.2) | a6 (+0.2) | 111,649 |
| 0.02 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Nc6 d4 | a6 (-0.2) | Bf5 (-0.2) | 90,861 |
| 0.02 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Nc6 d4 | a6 (-0.2) | Bf5 (-0.2) | 134,723 |
| 0.02 | Scandinavian Defense | Under 1400 | e4 d5 e5 d4 d3 Nc6 Bf4 | e6 (-0.5) | g5 (-0.5) | 41,115 |
| 0.02 | Scandinavian Defense | Under 1400 | e4 d5 e5 d4 Bc4 | Nc6 (-0.2) | e6 (-0.2) | 424,174 |
| 0.02 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 d3 Be7 Bf4 | O-O (+0.2) | a6 (+0.1) | 15,276 |
| 0.02 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 d3 Be7 Be3 | O-O (0.0) | a6 (0.0) | 12,454 |
| 0.02 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 d3 Nc6 Bf4 | e6 (-0.5) | g5 (-0.5) | 38,008 |
| 0.02 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 Bc4 | Nc6 (-0.2) | e6 (-0.2) | 565,607 |
| 0.02 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6 Bc4 | Bg4 (+0.6) | Bf5 (+0.6) | 403,822 |
| 0.02 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Bc4 Nf6 Nf3 | Bg4 (+0.6) | Bf5 (+0.6) | 166,425 |
| 0.02 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Bd3 | Bd6 (+0.1) | c5 (+0.1) | 417,713 |
| 0.02 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Bd3 | h6 (0.0) | c5 (0.0) | 70,030 |
| 0.02 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Bd3 | Bd6 (+0.1) | c5 (+0.1) | 947,175 |
| 0.02 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Bd3 Bd6 Bg5 | h6 (0.0) | c5 (0.0) | 21,949 |
| 0.02 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Bd3 | h6 (0.0) | c5 (0.0) | 86,075 |
| 0.02 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 e3 e6 Bd3 | Bd6 (+0.1) | c5 (+0.1) | 821,173 |
| 0.02 | Dutch Defense | Under 1400 | d4 f5 Nf3 Nf6 e3 e6 Ne5 | d6 (0.0) | c5 (0.0) | 9,109 |
| 0.02 | Dutch Defense | Under 1400 | d4 f5 e3 Nf6 Nf3 e6 Ne5 | d6 (0.0) | c5 (0.0) | 9,109 |
| 0.01 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Be7 | O-O (+0.4) | d4 (+0.4) | 3,187,821 |
| 0.01 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 Nc3 Nf6 Nf3 g6 | Bg5 (+0.4) | cxd5 (+0.4) | 57,747 |
| 0.01 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 Nc3 Nf6 Nf3 g6 | Bg5 (+0.4) | cxd5 (+0.4) | 272,335 |
| 0.01 | Queen's Gambit | 1800+ | d4 d5 c4 c6 Nc3 Nf6 Nf3 g6 | Bg5 (+0.4) | cxd5 (+0.4) | 742,416 |
| 0.01 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nf6 d3 Bc5 h3 | O-O (0.0) | Nd4 (0.0) | 78,447 |
| 0.01 | King's Pawn Game | Under 1400 | e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6 Ne2 | Bg7 (-0.2) | d6 (-0.2) | 386,672 |
| 0.01 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 Re1 | O-O (+0.2) | Ng4 (+0.2) | 819,947 |
| 0.01 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 h3 | Bd7 (+0.4) | Ne7 (+0.4) | 1,076,700 |
| 0.01 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 Re1 | O-O (+0.2) | Ng4 (+0.2) | 497,859 |
| 0.01 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 Nc3 | d6 (+0.1) | h6 (+0.1) | 563,552 |
| 0.01 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 Nc3 Nf6 d3 | d6 (+0.1) | h6 (+0.1) | 2,042,186 |
| 0.01 | French Defense | Under 1400 | e4 e6 Bc4 d5 exd5 exd5 Bd3 | Nf6 (-0.5) | Qg5 (-0.5) | 109,439 |
| 0.01 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 exd5 cxd5 Nc3 | Nf6 (0.0) | Nc6 (0.0) | 1,282,652 |
| 0.01 | Caro-Kann Defense | Under 1400 | e4 c6 Nc3 d5 exd5 cxd5 d4 | Nf6 (0.0) | Nc6 (0.0) | 719,682 |
| 0.01 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 exd5 cxd5 Nc3 | Nf6 (0.0) | Nc6 (0.0) | 2,433,541 |
| 0.01 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng5 | h6 (0.0) | Nf6 (-0.1) | 137,446 |
| 0.01 | Caro-Kann Defense | 1400–1800 | e4 c6 Nc3 d5 exd5 cxd5 d4 | Nf6 (0.0) | Nc6 (0.0) | 1,911,755 |
| 0.01 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 Nc3 | Nf6 (0.0) | Nc6 (0.0) | 1,157,509 |
| 0.01 | Caro-Kann Defense | 1800+ | e4 c6 Nc3 d5 exd5 cxd5 d4 | Nf6 (0.0) | Nc6 (0.0) | 1,610,132 |
| 0.01 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 d4 Nc6 Be3 | Bf5 (0.0) | e5 (0.0) | 19,750 |
| 0.01 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 Bc4 e6 d4 | Be7 (+0.6) | a6 (+0.6) | 165,815 |
| 0.01 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 e6 Bg5 Be7 Qd2 | Nbd7 (+0.7) | a6 (+0.7) | 35,278 |
| 0.01 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 e6 Bc4 | Be7 (+0.6) | a6 (+0.6) | 210,424 |
| 0.01 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 e6 Bg5 Be7 Qd2 | Nbd7 (+0.7) | a6 (+0.7) | 35,278 |
| 0.01 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 e6 Bc4 | Be7 (+0.6) | a6 (+0.6) | 210,424 |
| 0.01 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4 Nf6 Nf3 e6 d4 | Be7 (+0.6) | a6 (+0.6) | 165,815 |
| 0.01 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bxd6 | Qxd6 (+0.1) | cxd6 (+0.1) | 95,058 |
| 0.01 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 Nf3 e6 e3 Bd6 Bxd6 | Qxd6 (+0.1) | cxd6 (+0.1) | 95,058 |
| 0.01 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 Nf3 O-O e3 h6 Bh4 | b6 (+0.2) | Nbd7 (+0.1) | 171,367 |
| 0.01 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bxd6 | Qxd6 (+0.1) | cxd6 (+0.1) | 282,410 |
| 0.01 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 Nf3 e6 e3 Bd6 Bxd6 | Qxd6 (+0.1) | cxd6 (+0.1) | 282,410 |
| 0.01 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 Bf4 e6 e3 Bd6 Bxd6 | Qxd6 (+0.1) | cxd6 (+0.1) | 282,410 |
| 0.01 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 Nc3 | e6 (-0.2) | c5 (-0.2) | 435,146 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 | b6 (+0.2) | Nbd7 (+0.1) | 482,830 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 Nf3 O-O e3 h6 Bh4 | b6 (+0.2) | Nbd7 (+0.1) | 482,830 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bg5 O-O e3 h6 Bh4 | b6 (+0.2) | Nbd7 (+0.1) | 482,830 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nf3 Nf6 e3 | Be7 (+0.1) | b6 (+0.1) | 820,368 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 e3 Nf6 Nf3 | Be7 (+0.1) | b6 (+0.1) | 838,805 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 c4 e6 e3 | Be7 (+0.1) | b6 (+0.1) | 820,368 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 Bf4 e6 e3 Bd6 Bxd6 | Qxd6 (+0.1) | cxd6 (+0.1) | 292,644 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 e3 e6 c4 | Be7 (+0.1) | b6 (+0.1) | 629,506 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bxd6 | Qxd6 (+0.1) | cxd6 (+0.1) | 292,644 |
| 0.01 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 Nf3 e6 e3 Bd6 Bxd6 | Qxd6 (+0.1) | cxd6 (+0.1) | 292,644 |
| 0.01 | Dutch Defense | Under 1400 | d4 f5 c4 | Nf6 (+0.5) | e6 (+0.5) | 894,154 |
| 0.01 | Dutch Defense | Under 1400 | d4 f5 e3 Nf6 Bd3 e6 f4 | b6 (0.0) | g6 (0.0) | 4,373 |
| 0.01 | Dutch Defense | 1400–1800 | d4 f5 c4 | Nf6 (+0.5) | e6 (+0.5) | 2,964,118 |
| 0.01 | Dutch Defense | 1800+ | d4 f5 c4 | Nf6 (+0.5) | e6 (+0.5) | 3,717,350 |
| 0.01 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 g3 Bb4 Bd2 | O-O (+0.3) | d5 (+0.3) | 14,276 |
| 0.01 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 g3 g6 Bg2 Bg7 c4 | O-O (+0.5) | d6 (+0.5) | 18,823 |
| 0.00 | Italian Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 d6 | Ng5 (+0.2) | c3 (+0.2) | 1,520,012 |
| 0.00 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6 d4 exd4 cxd4 Bb6 | O-O (+0.6) | Bb5 (+0.5) | 709,785 |
| 0.00 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6 Qf3 Bd7 | Ba4 (+0.8) | Bd3 (+0.7) | 83,863 |
| 0.00 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 h6 | d4 (+0.8) | O-O (+0.5) | 18,677,475 |
| 0.00 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 h6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 | O-O (+1.3) | Nc3 (+1.2) | 612,610 |
| 0.00 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 h6 d4 exd4 Nxd4 Nxd4 Qxd4 c5 | Qd5 (+3.3) | Qd3 (+3.2) | 243,126 |
| 0.00 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 h6 d4 exd4 Nxd4 Ne5 | Bb3 (+0.8) | Be2 (+0.8) | 318,317 |
| 0.00 | Italian Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 h6 d4 d6 | dxe5 (+0.8) | Nc3 (+0.8) | 482,048 |
| 0.00 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6 d4 exd4 cxd4 Bb6 | O-O (+0.6) | Bb5 (+0.5) | 638,282 |
| 0.00 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 d6 d4 exd4 cxd4 Bb6 O-O h6 | Nc3 (+1.1) | h3 (+0.9) | 47,920 |
| 0.00 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 h6 | O-O (+0.3) | c3 (+0.3) | 826,761 |
| 0.00 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 h6 | d4 (+0.8) | O-O (+0.5) | 3,319,895 |
| 0.00 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 h6 d4 exd4 Nxd4 Ne5 | Bb3 (+0.8) | Be2 (+0.8) | 99,059 |
| 0.00 | Italian Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 h6 d4 d6 | dxe5 (+0.8) | Nc3 (+0.8) | 58,316 |
| 0.00 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 Nxe5 Qd4 Ng4 Qxe4+ Ne3 Bc5 | O-O (-0.4) | d3 (-0.4) | 15,158 |
| 0.00 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 bxc6 Nxe5 Bd6 | Nf3 (+1.5) | Nc4 (+1.4) | 65,060 |
| 0.00 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 O-O Nf6 d3 Bg4 | h3 (+0.1) | Re1 (0.0) | 30,618 |
| 0.00 | Ruy Lopez | Under 1400 | e4 e5 Nf3 Nc6 Bb5 Nd4 Nxd4 exd4 d3 Bc5 | O-O (+0.5) | Qh5 (+0.5) | 45,209 |
| 0.00 | Ruy Lopez | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 d4 exd4 Nxd4 c5 | Nf3 (0.0) | Ne2 (0.0) | 114,122 |
| 0.00 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Be7 | Re1 (+0.4) | d4 (+0.4) | 965,407 |
| 0.00 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Bc5 | c3 (+0.3) | a4 (+0.3) | 575,058 |
| 0.00 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 d6 | Re1 (+0.5) | a4 (+0.4) | 177,245 |
| 0.00 | Ruy Lopez | 1800+ | e4 e5 Nf3 Nc6 Bb5 d6 d4 exd4 Nxd4 Bd7 Nxc6 bxc6 Bc4 Nf6 | Nc3 (+0.4) | O-O (+0.4) | 63,915 |
| 0.00 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 Nf6 e5 Nh5 g4 c5 | Qe4 (+6.9) | Qd5 (+6.7) | 31,703 |
| 0.00 | Scotch Game | Under 1400 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 b6 Nc3 Bb7 | Qe5+ (+1.9) | Nb5 (+1.8) | 66,111 |
| 0.00 | Scotch Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 | Nc3 (+0.1) | Bd3 (+0.1) | 1,378,790 |
| 0.00 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 | Be3 (+0.2) | Nxc6 (+0.2) | 4,257,110 |
| 0.00 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qxd4 d6 Nc3 Be6 | Be3 (+1.5) | f4 (+1.4) | 108,153 |
| 0.00 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4 Ba6 | b3 (0.0) | Qe4 (0.0) | 143,118 |
| 0.00 | Scotch Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qf6 | Be3 (+0.2) | Nxc6 (+0.2) | 725,960 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Nf6 Nf3 Bg4 | Be2 (+0.3) | c4 (+0.3) | 1,067,821 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 e6 | Bd3 (+0.2) | a3 (+0.2) | 580,042 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 Nc6 e3 f6 | Nf3 (+0.8) | Bd3 (+0.7) | 761,876 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 Nf6 e3 Nc6 Nf3 Bg4 | Be2 (+0.3) | c4 (+0.3) | 1,067,821 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 Nf6 e3 Bf5 | Nf3 (+0.2) | Bd3 (+0.1) | 781,160 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 e6 e3 Bd6 | Bg3 (+0.2) | Qg4 (+0.2) | 985,012 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 Bf5 | e3 (+0.2) | c4 (+0.2) | 4,478,330 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 Bf5 e3 e6 Nf3 Nc6 | Bd3 (+0.2) | a3 (+0.2) | 153,240 |
| 0.00 | London System | Under 1400 | d4 d5 Bf4 Bf5 e3 Nf6 | Nf3 (+0.2) | Bd3 (+0.1) | 420,112 |
| 0.00 | London System | 1400–1800 | d4 d5 Bf4 Nf6 e3 Bf5 | Nf3 (+0.2) | Bd3 (+0.1) | 1,848,439 |
| 0.00 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Nf6 Nf3 Bg4 | Be2 (+0.3) | c4 (+0.3) | 1,232,280 |
| 0.00 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 Bf5 Nf3 e6 | Bd3 (+0.2) | a3 (+0.2) | 782,280 |
| 0.00 | London System | 1400–1800 | d4 d5 Bf4 Nc6 e3 f6 | Nf3 (+0.8) | Bd3 (+0.7) | 505,574 |
| 0.00 | London System | 1400–1800 | d4 d5 Bf4 e6 e3 Bd6 | Bg3 (+0.2) | Qg4 (+0.2) | 2,028,463 |
| 0.00 | London System | 1400–1800 | d4 d5 Bf4 Bf5 | e3 (+0.2) | c4 (+0.2) | 7,174,204 |
| 0.00 | London System | 1400–1800 | d4 d5 Bf4 Bf5 e3 e6 Nf3 Nc6 | Bd3 (+0.2) | a3 (+0.2) | 194,432 |
| 0.00 | London System | 1400–1800 | d4 d5 Bf4 Bf5 e3 Nf6 | Nf3 (+0.2) | Bd3 (+0.1) | 821,138 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2 Bg4 | Qb3 (+0.1) | Ngf3 (+0.1) | 39,106 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 c5 c3 Qb6 | Qb3 (+0.1) | Qc2 (-0.1) | 167,486 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 Nf6 e3 Bf5 | Nf3 (+0.2) | Bd3 (+0.1) | 1,590,401 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 e6 e3 Bd6 | Bg3 (+0.2) | Qg4 (+0.2) | 1,649,299 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 e6 e3 Bd6 Bg3 f5 | Nf3 (+0.7) | c4 (+0.7) | 83,251 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 Bf5 | e3 (+0.2) | c4 (+0.2) | 3,023,805 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 Bf5 e3 Nf6 | Nf3 (+0.2) | Bd3 (+0.1) | 393,285 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 Nc6 e3 f6 | Nf3 (+0.8) | Bd3 (+0.7) | 149,995 |
| 0.00 | London System | 1800+ | d4 d5 Bf4 c6 e3 e6 | Nf3 (+0.5) | c4 (+0.4) | 275,262 |
| 0.00 | Queen's Gambit | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 | Nf3 (+0.3) | Bg5 (+0.3) | 1,873,732 |
| 0.00 | Queen's Gambit | Under 1400 | d4 d5 c4 e6 Nc3 Bb4 | Bd2 (+0.2) | cxd5 (+0.2) | 620,036 |
| 0.00 | Queen's Gambit | Under 1400 | d4 d5 c4 Nf6 Nc3 e6 | Nf3 (+0.3) | Bg5 (+0.3) | 1,164,619 |
| 0.00 | Queen's Gambit | Under 1400 | d4 d5 c4 Nf6 Nc3 c6 | Nf3 (+0.3) | e3 (+0.3) | 420,831 |
| 0.00 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 | Nc3 (+0.3) | Nf3 (+0.3) | 5,316,027 |
| 0.00 | Queen's Gambit | Under 1400 | d4 d5 c4 c6 Nc3 Nf6 | Nf3 (+0.3) | e3 (+0.3) | 1,310,169 |
| 0.00 | Queen's Gambit | 1400–1800 | d4 d5 c4 dxc4 Nc3 Nc6 | Nf3 (+0.8) | d5 (+0.8) | 1,097,523 |
| 0.00 | Queen's Gambit | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 h6 | Bh4 (+0.2) | Bxf6 (+0.2) | 248,824 |
| 0.00 | Queen's Gambit | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Bb4 | e3 (+0.5) | cxd5 (+0.4) | 830,613 |
| 0.00 | Queen's Gambit | 1400–1800 | d4 d5 c4 e6 Nc3 Bb4 | Nf3 (+0.2) | cxd5 (+0.2) | 2,125,302 |
| 0.00 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 | Nc3 (+0.3) | Nf3 (+0.3) | 15,858,497 |
| 0.00 | Queen's Gambit | 1400–1800 | d4 d5 c4 c6 Nc3 Nf6 | Nf3 (+0.3) | e3 (+0.3) | 5,372,234 |
| 0.00 | Queen's Gambit | 1400–1800 | d4 d5 c4 Nf6 Nc3 e6 Bg5 Bb4 | e3 (+0.5) | cxd5 (+0.4) | 830,613 |
| 0.00 | Queen's Gambit | 1400–1800 | d4 d5 c4 Nf6 Nc3 c6 | Nf3 (+0.3) | e3 (+0.3) | 1,098,672 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 | Bh4 (+0.1) | Bxf6 (+0.1) | 617,642 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7 | Bd3 (+0.2) | Qc2 (+0.2) | 441,590 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 h6 | Bh4 (+0.2) | Bxf6 (+0.2) | 363,865 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Bb4 | e3 (+0.5) | cxd5 (+0.4) | 588,589 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 e6 Nc3 Bb4 | Nf3 (+0.2) | cxd5 (+0.2) | 1,225,461 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 c6 | Nc3 (+0.3) | Nf3 (+0.3) | 20,159,662 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 c6 Nc3 Nf6 | Nf3 (+0.3) | e3 (+0.3) | 9,278,561 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 c6 Nc3 Nf6 Nf3 e6 Bg5 Bb4 | e3 (+0.5) | Qb3 (+0.4) | 207,170 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 Nf6 Nc3 c6 | Nf3 (+0.3) | e3 (+0.3) | 1,166,811 |
| 0.00 | Queen's Gambit | 1800+ | d4 d5 c4 Nf6 Nc3 g6 | cxd5 (+0.4) | Nf3 (+0.3) | 403,470 |
| 0.00 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 | Bc5 (+0.2) | Be7 (+0.2) | 8,717,419 |
| 0.00 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 Nc3 | O-O (+0.1) | h6 (+0.1) | 741,421 |
| 0.00 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Bc4 Nf6 Nc3 Bc5 d3 | O-O (+0.1) | h6 (+0.1) | 4,572,522 |
| 0.00 | King's Pawn Game | Under 1400 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 Bc5 d3 | O-O (+0.1) | h6 (+0.1) | 4,572,522 |
| 0.00 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 d3 Bc5 h3 | O-O (0.0) | h6 (+0.1) | 316,945 |
| 0.00 | King's Pawn Game | Under 1400 | e4 e5 Bc4 Nf6 Nf3 Nc6 d3 | Bc5 (+0.2) | Be7 (+0.2) | 8,717,419 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 O-O Bg5 | h6 (0.0) | Be7 (+0.1) | 169,926 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 Nc3 | O-O (+0.1) | h6 (+0.1) | 1,057,125 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bc4 Bc5 Nc3 Nf6 d3 | O-O (+0.1) | h6 (+0.1) | 5,278,734 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 Bxc6+ bxc6 d3 | Nf6 (-0.2) | Be7 (-0.1) | 385,130 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Bb5 d6 d4 exd4 Qxd4 | Bd7 (+0.5) | Nf6 (+0.5) | 110,082 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 | O-O (+0.3) | b6 (+0.3) | 205,355 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bb5 | O-O (+0.2) | Bb6 (+0.2) | 83,742 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Nf3 Nc6 Nc3 Nf6 Bc4 Bc5 d3 | O-O (+0.1) | h6 (+0.1) | 5,278,734 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 d3 Bc5 h3 | O-O (0.0) | h6 (+0.1) | 757,979 |
| 0.00 | King's Pawn Game | 1400–1800 | e4 e5 Bc4 Nf6 Nf3 Nc6 d3 | Bc5 (+0.2) | Be7 (+0.2) | 10,865,978 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 h3 | h6 (+0.2) | a5 (+0.2) | 262,949 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 Bb3 | a6 (+0.1) | a5 (+0.1) | 167,579 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 | Ba5 (-0.1) | Be7 (0.0) | 1,902,442 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 O-O | Nf6 (-0.4) | d6 (-0.3) | 120,949 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O | Be7 (+0.3) | b5 (+0.3) | 4,429,618 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 d3 | b5 (+0.2) | Bc5 (+0.2) | 1,477,319 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 d3 b5 Bb3 | Be7 (+0.2) | Bc5 (+0.2) | 915,273 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 d3 b5 Bb3 Be7 c3 | O-O (+0.1) | d5 (+0.1) | 199,042 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 d3 b5 Bb3 Be7 O-O | O-O (+0.2) | d6 (+0.2) | 159,454 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4 | O-O (+0.3) | b6 (+0.3) | 377,356 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bb5 | O-O (+0.2) | Bb6 (+0.2) | 73,804 |
| 0.00 | King's Pawn Game | 1800+ | e4 e5 Bc4 Nf6 d3 Bc5 h3 | O-O (0.0) | h6 (+0.1) | 205,874 |
| 0.00 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bc4 e6 d3 d5 exd5 exd5 Bb3 | Nf6 (-0.3) | Qe7+ (-0.3) | 97,430 |
| 0.00 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 Bc4 e6 d4 | cxd4 (0.0) | d5 (+0.1) | 584,670 |
| 0.00 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb3 | Nf6 (+0.1) | Bb4+ (+0.2) | 44,046 |
| 0.00 | Sicilian Defense | Under 1400 | e4 c5 Nf3 Nc6 c3 e6 Bb5 | a6 (+0.2) | d5 (+0.2) | 39,820 |
| 0.00 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 Nf3 e6 d4 | cxd4 (0.0) | d5 (+0.1) | 584,670 |
| 0.00 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 Qf3 e6 Ne2 | Nf6 (-0.7) | Ne5 (-0.7) | 97,173 |
| 0.00 | Sicilian Defense | Under 1400 | e4 c5 Bc4 Nc6 d3 e6 Nc3 | Nf6 (-0.2) | a6 (-0.1) | 50,618 |
| 0.00 | Sicilian Defense | Under 1400 | e4 c5 d4 cxd4 Qxd4 Nc6 Qa4 | Nf6 (-0.1) | e6 (-0.1) | 494,065 |
| 0.00 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 N1c3 a6 Na3 | b5 (+0.4) | Nf6 (+0.4) | 298,218 |
| 0.00 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb3 | Nf6 (+0.1) | Bb4+ (+0.2) | 594,838 |
| 0.00 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 Bc4 e6 d4 | cxd4 (0.0) | d5 (+0.1) | 1,884,994 |
| 0.00 | Sicilian Defense | 1400–1800 | e4 c5 Nf3 Nc6 c3 e6 Bb5 | a6 (+0.2) | d5 (+0.2) | 202,040 |
| 0.00 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 Nc3 a6 a4 | Nc6 (-0.2) | Nf6 (-0.2) | 324,990 |
| 0.00 | Sicilian Defense | 1400–1800 | e4 c5 Bc4 e6 d3 a6 a4 | Nc6 (-0.1) | d5 (0.0) | 82,058 |
| 0.00 | Sicilian Defense | 1400–1800 | e4 c5 d4 cxd4 Qxd4 Nc6 Qa4 | Nf6 (-0.1) | e6 (-0.1) | 775,684 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb5 d6 N1c3 a6 Na3 | b5 (+0.4) | Nf6 (+0.4) | 1,375,201 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 e5 Nb3 | Nf6 (+0.1) | Bb4+ (+0.2) | 862,022 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Re1 | Nf6 (+0.3) | e5 (+0.3) | 328,017 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7 Bxc6 | dxc6 (+0.3) | bxc6 (+0.3) | 83,034 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bb5 g6 Bxc6 | dxc6 (+0.4) | bxc6 (+0.4) | 899,230 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 Bc4 e6 d4 | cxd4 (0.0) | d5 (+0.1) | 808,628 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 c3 d5 exd5 Qxd5 d4 Bg4 Be2 e6 h3 | Bh5 (+0.5) | Bxf3 (+0.5) | 15,649 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 Nf3 Nc6 c3 d5 exd5 Qxd5 Bb5 | Bg4 (-0.1) | Nf6 (-0.1) | 72,893 |
| 0.00 | Sicilian Defense | 1800+ | e4 c5 c3 Nc6 d4 cxd4 cxd4 d5 e5 Bf5 Bb5 | e6 (-0.1) | Rc8 (-0.1) | 30,280 |
| 0.00 | French Defense | Under 1400 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 | Bd6 (+0.2) | c5 (+0.2) | 179,276 |
| 0.00 | French Defense | Under 1400 | e4 e6 Nf3 d5 e5 c5 d4 Nc6 c3 | Qb6 (+0.2) | Bd7 (+0.3) | 370,060 |
| 0.00 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 | Qb6 (+0.2) | Bd7 (+0.3) | 863,956 |
| 0.00 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 Nf3 Nc6 c3 | Qb6 (+0.2) | Bd7 (+0.3) | 370,060 |
| 0.00 | French Defense | Under 1400 | e4 e6 d4 d5 e5 c5 dxc5 | Bxc5 (-0.4) | Nc6 (-0.4) | 399,387 |
| 0.00 | French Defense | Under 1400 | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 | Bd6 (+0.2) | c5 (+0.2) | 179,276 |
| 0.00 | French Defense | Under 1400 | e4 e6 d4 d5 exd5 exd5 c4 | Nf6 (-0.1) | Bb4+ (-0.1) | 191,859 |
| 0.00 | French Defense | Under 1400 | e4 e6 Nc3 d5 exd5 exd5 Qf3 | Nf6 (-0.3) | d4 (-0.3) | 56,804 |
| 0.00 | French Defense | Under 1400 | e4 e6 e5 d5 d4 c5 dxc5 | Bxc5 (-0.4) | Nc6 (-0.4) | 399,387 |
| 0.00 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 | Qb6 (+0.2) | Bd7 (+0.3) | 4,050,505 |
| 0.00 | French Defense | 1400–1800 | e4 e6 d4 d5 e5 c5 Nf3 Nc6 c3 | Qb6 (+0.2) | Bd7 (+0.3) | 986,094 |
| 0.00 | French Defense | 1400–1800 | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 | Bd6 (+0.2) | c5 (+0.2) | 1,614,242 |
| 0.00 | French Defense | 1400–1800 | e4 e6 d4 d5 exd5 exd5 c4 | Nf6 (-0.1) | Bb4+ (-0.1) | 1,273,126 |
| 0.00 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Nc3 Bd6 Be2 | O-O (-0.1) | c6 (-0.1) | 77,033 |
| 0.00 | French Defense | 1400–1800 | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 | Bd6 (+0.2) | c5 (+0.2) | 1,614,242 |
| 0.00 | French Defense | 1400–1800 | e4 e6 Nf3 d5 e5 c5 d4 Nc6 c3 | Qb6 (+0.2) | Bd7 (+0.3) | 986,094 |
| 0.00 | French Defense | 1400–1800 | e4 e6 Nf3 d5 e5 c5 c3 Nc6 d4 | Qb6 (+0.2) | Bd7 (+0.3) | 815,961 |
| 0.00 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Nf3 Nf6 Bd3 | Bd6 (+0.2) | c5 (+0.2) | 3,343,672 |
| 0.00 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Bd3 Nf6 Nf3 | Bd6 (+0.2) | c5 (+0.2) | 663,707 |
| 0.00 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 Bd3 Nf6 Ne2 | Bd6 (0.0) | c5 (0.0) | 314,443 |
| 0.00 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 c4 | Nf6 (-0.1) | Bb4+ (-0.1) | 2,466,399 |
| 0.00 | French Defense | 1800+ | e4 e6 d4 d5 exd5 exd5 c4 Nf6 cxd5 | Nxd5 (-0.1) | Bb4+ (-0.1) | 178,205 |
| 0.00 | French Defense | 1800+ | e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 | Qb6 (+0.2) | Bd7 (+0.3) | 6,376,264 |
| 0.00 | French Defense | 1800+ | e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Be3 | Nc6 (+0.3) | cxd4 (+0.3) | 96,760 |
| 0.00 | French Defense | 1800+ | e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 | Nc6 (+0.4) | cxd4 (+0.4) | 1,326,085 |
| 0.00 | French Defense | 1800+ | e4 e6 Nf3 d5 exd5 exd5 d4 Nf6 Bd3 | Bd6 (+0.2) | c5 (+0.2) | 3,343,672 |
| 0.00 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 e5 Bf5 Nf3 e6 Nc3 | c5 (+0.2) | Nd7 (+0.3) | 460,602 |
| 0.00 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 f4 | c5 (-0.2) | Nh6 (-0.1) | 29,538 |
| 0.00 | Caro-Kann Defense | Under 1400 | e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng5 | e6 (-0.2) | Nf6 (-0.1) | 61,001 |
| 0.00 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 c3 | Bg4 (+0.1) | Bf5 (+0.1) | 89,522 |
| 0.00 | Caro-Kann Defense | Under 1400 | e4 c6 Nf3 d5 exd5 cxd5 Nc3 | Nf6 (0.0) | Nc6 (0.0) | 1,184,913 |
| 0.00 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 d4 | Nc6 (-0.3) | Bg4 (-0.3) | 136,501 |
| 0.00 | Caro-Kann Defense | Under 1400 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Nc6 Qf3 | Nf6 (-1.0) | e5 (-1.0) | 70,431 |
| 0.00 | Caro-Kann Defense | Under 1400 | e4 c6 Nc3 d5 exd5 cxd5 Nf3 | Nf6 (0.0) | Nc6 (0.0) | 294,786 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 e5 Bf5 Nf3 e6 Nc3 | c5 (+0.2) | Nd7 (+0.3) | 735,567 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 f4 | c5 (-0.2) | Nh6 (-0.1) | 206,273 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 c3 | Bg4 (+0.1) | Bf5 (+0.1) | 446,622 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 c3 | Bg4 (+0.1) | Bf5 (+0.1) | 446,622 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 Nf3 d5 exd5 cxd5 Nc3 | Nf6 (0.0) | Nc6 (0.0) | 1,281,811 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb3 Nf6 d4 | Nc6 (-0.3) | Bg4 (-0.3) | 403,802 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Nc6 Nf3 | Bg4 (-0.3) | a6 (-0.2) | 308,893 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 Bc4 d5 exd5 cxd5 Bb5+ Nc6 Qf3 | Nf6 (-1.0) | e5 (-1.0) | 71,248 |
| 0.00 | Caro-Kann Defense | 1400–1800 | e4 c6 Nc3 d5 exd5 cxd5 Nf3 | Nf6 (0.0) | Nc6 (0.0) | 337,167 |
| 0.00 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 e5 Bf5 Bd3 Bxd3 Qxd3 e6 f4 | c5 (-0.2) | Nh6 (-0.1) | 393,602 |
| 0.00 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 e5 Bf5 Nf3 e6 Nc3 | c5 (+0.2) | Nd7 (+0.3) | 162,035 |
| 0.00 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 Nc6 Bg5 | e6 (+0.1) | dxc4 (+0.1) | 243,719 |
| 0.00 | Caro-Kann Defense | 1800+ | e4 c6 d4 d5 exd5 cxd5 Nf3 Nc6 c3 | Bg4 (+0.1) | Bf5 (+0.1) | 762,855 |
| 0.00 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 Bb5 Bg4 c3 | e6 (0.0) | Qb6 (0.0) | 55,838 |
| 0.00 | Caro-Kann Defense | 1800+ | e4 c6 Nf3 d5 exd5 cxd5 d4 Nc6 c3 | Bg4 (+0.1) | Bf5 (+0.1) | 762,855 |
| 0.00 | Caro-Kann Defense | 1800+ | e4 c6 Nc3 d5 exd5 cxd5 Nf3 | Nf6 (0.0) | Nc6 (0.0) | 137,088 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 Nf3 | Bg4 (0.0) | Nc6 (0.0) | 768,480 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 d4 Nc6 Nf3 | Bg4 (-0.1) | e5 (0.0) | 121,308 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Bc4 | Nxc3 (+0.2) | e6 (+0.3) | 228,099 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nc3 Nxd5 Nf3 | Nxc3 (+0.1) | g6 (+0.2) | 170,666 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Nf3 Nxd5 Nc3 | Nxc3 (+0.1) | g6 (+0.2) | 36,809 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 Bc4 Nxd5 Nc3 | Nxc3 (+0.2) | e6 (+0.3) | 17,798 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 exd5 Nf6 d4 Nxd5 Bc4 | e6 (+0.3) | Bf5 (+0.4) | 38,649 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 e5 d4 Nf3 Nc6 Bc4 | e6 (-0.3) | g5 (-0.1) | 128,235 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 Nc3 d4 Nd5 e6 Nf4 e5 Nfh3 | Nc6 (-0.8) | g5 (-0.7) | 10,332 |
| 0.00 | Scandinavian Defense | Under 1400 | e4 d5 Nf3 dxe4 Ng5 Nf6 Nc3 | Bf5 (-1.2) | Bg4 (-1.1) | 189,427 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 | Qd8 (+0.7) | Qd6 (+0.7) | 45,057,687 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 | Nf6 (+0.7) | Bf5 (+0.7) | 7,167,757 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 e6 Bg5 Be7 Bd3 | O-O (+0.7) | Nc6 (+0.8) | 110,252 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4 e6 Bg5 Be7 Bc4 | O-O (+0.7) | a6 (+0.8) | 84,679 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d3 | e6 (+0.3) | Bf5 (+0.3) | 157,622 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 e6 Bg5 Be7 Bd3 | O-O (+0.7) | Nc6 (+0.8) | 110,252 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nc3 Qd8 d4 Nf6 Nf3 e6 Bg5 Be7 Bc4 | O-O (+0.7) | a6 (+0.8) | 84,679 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 exd5 Qxd5 Nf3 Bg4 Be2 Nf6 Nc3 | Qa5 (+0.5) | Qf5 (+0.5) | 162,711 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 Nf3 Nc6 Bc4 | e6 (-0.3) | g5 (-0.1) | 117,359 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 f4 Nc6 Bb5 | Bd7 (-0.3) | Qd5 (-0.3) | 15,765 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 e5 d4 Bc4 Nc6 Nf3 | e6 (-0.3) | g5 (-0.1) | 74,392 |
| 0.00 | Scandinavian Defense | 1400–1800 | e4 d5 Nf3 dxe4 Ng5 Nf6 Nc3 | Bf5 (-1.2) | Bg4 (-1.1) | 739,453 |
| 0.00 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 | Qa5 (+0.7) | Qd6 (+0.7) | 24,168,698 |
| 0.00 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 d4 c6 Bd2 Qc7 Nf3 Nf6 h3 | Bf5 (+0.9) | Nbd7 (+1.0) | 13,047 |
| 0.00 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 | Nf6 (+0.6) | c6 (+0.7) | 3,132,232 |
| 0.00 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 Nc3 Qa5 Bc4 Nf6 d3 Bg4 Ne2 | e6 (+0.4) | Nc6 (+0.4) | 26,510 |
| 0.00 | Scandinavian Defense | 1800+ | e4 d5 exd5 Qxd5 d4 Nc6 Nf3 Bg4 c3 | O-O-O (-0.1) | e5 (-0.1) | 107,910 |
| 0.00 | Scandinavian Defense | 1800+ | e4 d5 e5 c5 f4 Nc6 Nf3 | Bg4 (-0.5) | Bf5 (-0.5) | 630,808 |
| 0.00 | Scandinavian Defense | 1800+ | e4 d5 e5 c5 c3 | Nc6 (0.0) | Bf5 (+0.1) | 422,348 |
| 0.00 | Scandinavian Defense | 1800+ | e4 d5 Nf3 dxe4 Ng5 Nf6 Nc3 | Bf5 (-1.2) | Bg4 (-1.1) | 798,416 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 | O-O (+0.2) | Nbd7 (+0.2) | 133,897 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 c4 e6 cxd5 exd5 Nf3 | Nf6 (0.0) | c6 (+0.1) | 171,576 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 e3 | e6 (+0.1) | c5 (+0.1) | 4,772,373 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 Bf4 Nf6 Nf3 | e6 (+0.1) | c5 (+0.1) | 2,068,909 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 Nf3 Nc6 e3 | Nf6 (+0.4) | Bg4 (+0.5) | 3,188,978 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 Nf3 | Nf6 (+0.4) | Bg4 (+0.5) | 1,924,841 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 Bb5 | Bd7 (+0.4) | Qd6 (+0.4) | 1,041,626 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 e3 Nc6 Nc3 | Nf6 (-0.1) | Bf5 (0.0) | 790,406 |
| 0.00 | Queen's Pawn Game | Under 1400 | d4 d5 Nc3 | Nf6 (0.0) | Bf5 (+0.1) | 19,741,153 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 | O-O (+0.2) | Nbd7 (+0.2) | 1,123,205 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 | h6 (+0.1) | Nbd7 (+0.2) | 275,119 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 Nf3 O-O e3 | h6 (+0.1) | Nbd7 (+0.2) | 578,311 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nc3 Nf6 Nf3 | Be7 (+0.2) | Bb4 (+0.3) | 4,100,021 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nf3 Nf6 Nc3 | Be7 (+0.2) | Bb4 (+0.3) | 2,161,462 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 Nf3 Nf6 g3 | Be7 (+0.2) | dxc4 (+0.3) | 733,431 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 e3 Nf6 a3 | c5 (-0.1) | Be7 (+0.1) | 331,025 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 c4 e6 cxd5 exd5 Nf3 | Nf6 (0.0) | c6 (+0.1) | 348,072 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 e3 | e6 (+0.1) | c5 (+0.1) | 9,096,980 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 O-O Bd3 | c5 (0.0) | b6 (+0.1) | 214,440 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 e3 e6 Bd3 Bd6 Bg3 | O-O (0.0) | c5 (+0.1) | 202,911 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Bf4 Nf6 Nf3 | e6 (+0.1) | c5 (+0.1) | 3,868,448 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 Bf4 | e6 (+0.1) | c5 (+0.1) | 3,423,077 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 c4 | e6 (+0.2) | c6 (+0.2) | 2,166,101 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 c4 e6 Nc3 | Be7 (+0.2) | Bb4 (+0.3) | 2,161,462 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Nf3 Nf6 c4 e6 g3 | Be7 (+0.2) | dxc4 (+0.3) | 733,431 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 e3 Nf6 c4 e6 a3 | c5 (-0.1) | Be7 (+0.1) | 331,025 |
| 0.00 | Queen's Pawn Game | 1400–1800 | d4 d5 Nc3 | Nf6 (0.0) | Bf5 (+0.1) | 15,260,825 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 | O-O (+0.2) | Nbd7 (+0.2) | 2,256,238 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 | h6 (+0.1) | Nbd7 (+0.2) | 780,187 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 Nf3 O-O e3 | h6 (+0.1) | Nbd7 (+0.2) | 1,522,747 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Nf3 | Be7 (+0.2) | Bb4 (+0.3) | 5,852,016 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bg5 O-O e3 | h6 (+0.1) | Nbd7 (+0.2) | 1,522,747 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O e3 b6 Rc1 | Bb7 (+0.2) | c5 (+0.2) | 19,095 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 | c6 (+0.3) | Be7 (+0.3) | 3,184,306 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Nf3 | c6 (+0.1) | Bb4 (+0.2) | 807,701 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nf3 Nf6 Nc3 | Be7 (+0.2) | Bb4 (+0.3) | 5,664,789 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 Nf3 Nf6 g3 dxc4 Bg2 | c5 (+0.3) | Nc6 (+0.3) | 386,841 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 Bg5 | c6 (+0.3) | Be7 (+0.3) | 3,184,306 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 cxd5 exd5 Nc3 Nf6 Nf3 | c6 (+0.1) | Bb4 (+0.2) | 807,701 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 c4 e6 cxd5 exd5 Nf3 | Nf6 (0.0) | c6 (+0.1) | 234,495 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 c4 | e6 (+0.2) | c6 (+0.2) | 5,726,709 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 c4 e6 Nc3 | Be7 (+0.2) | Bb4 (+0.3) | 5,664,789 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 Bf4 | e6 (+0.1) | c5 (+0.1) | 5,543,244 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 g3 e6 Bg2 | Be7 (+0.2) | c5 (+0.2) | 1,877,047 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 g3 e6 Bg2 Be7 O-O | O-O (+0.2) | b5 (+0.3) | 680,172 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Nf3 Nf6 g3 e6 Bg2 Be7 O-O O-O c3 | c5 (0.0) | Nbd7 (+0.1) | 57,403 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 e3 | e6 (+0.1) | c5 (+0.1) | 8,123,924 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 e3 e6 Nf3 Bd6 Bg3 O-O Bd3 | c5 (0.0) | b6 (+0.1) | 355,095 |
| 0.00 | Queen's Pawn Game | 1800+ | d4 d5 Bf4 Nf6 Nf3 | e6 (+0.1) | c5 (+0.1) | 2,404,833 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 e3 e6 Nf3 | b6 (+0.4) | Be7 (+0.6) | 68,896 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 e3 e6 Nf3 b6 c3 | Bb7 (+0.3) | Be7 (+0.4) | 7,108 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 e3 e6 Nf3 b6 c4 | Bb7 (+0.5) | Bb4+ (+0.5) | 3,473 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 e3 e6 c3 | Be7 (+0.3) | b6 (+0.4) | 15,566 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 Nf3 e6 e3 | b6 (+0.4) | Be7 (+0.6) | 76,127 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 Nf3 e6 e3 b6 c3 | Bb7 (+0.3) | Be7 (+0.4) | 7,108 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Bf4 Nf6 Nf3 e6 e3 b6 c4 | Bb7 (+0.5) | Bb4+ (+0.5) | 3,473 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Nc3 | e6 (+0.5) | d6 (+0.5) | 295,645 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Nc3 e6 Bg5 | Be7 (+0.3) | Bb4 (+0.4) | 55,467 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 c4 Nf6 Nf3 e6 g3 | Be7 (+0.5) | Bb4+ (+0.6) | 6,929 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Nf3 Nf6 e3 e6 Be2 | b6 (+0.4) | Be7 (+0.4) | 8,431 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 Nf3 Nf6 Bf4 e6 e3 | b6 (+0.4) | Be7 (+0.6) | 76,127 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 e3 | Nf6 (+0.4) | e6 (+0.4) | 549,042 |
| 0.00 | Dutch Defense | Under 1400 | d4 f5 e3 Nf6 Nf3 e6 Be2 | b6 (+0.4) | Be7 (+0.4) | 8,431 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 | e6 (+0.5) | d6 (+0.5) | 1,508,211 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 Bg5 | Be7 (+0.3) | Bb4 (+0.4) | 459,861 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 Bg5 Be7 Nf3 O-O e3 | b6 (+0.3) | h6 (+0.3) | 83,003 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nc3 e6 Bg5 Be7 e3 O-O Nf3 | b6 (+0.3) | h6 (+0.3) | 27,045 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 c4 Nf6 Nf3 e6 g3 | Be7 (+0.5) | Bb4+ (+0.6) | 46,639 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 e6 Nf3 Be7 c3 | O-O (+0.3) | b6 (+0.4) | 21,558 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 e6 c3 | Be7 (+0.3) | b6 (+0.4) | 47,300 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 e3 e6 Be2 | Be7 (+0.4) | Bd6 (+0.5) | 29,146 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 Nf3 e6 e3 Be7 c3 | O-O (+0.3) | b6 (+0.4) | 21,558 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Bf4 Nf6 Nf3 e6 h3 | Be7 (+0.4) | Bd6 (+0.4) | 33,156 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Nf3 Nf6 Bf4 e6 h3 | Be7 (+0.4) | Bd6 (+0.4) | 33,156 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Nf3 Nf6 c4 e6 g3 | Be7 (+0.5) | Bb4+ (+0.6) | 46,639 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 e3 | Nf6 (+0.4) | e6 (+0.4) | 840,436 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Nc3 Nf6 Bg5 e6 e3 | Be7 (+0.2) | d5 (+0.3) | 13,741 |
| 0.00 | Dutch Defense | 1400–1800 | d4 f5 Nc3 Nf6 Bf4 e6 a3 | Be7 (+0.2) | d5 (+0.2) | 9,083 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 | e6 (+0.5) | d6 (+0.5) | 2,223,131 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 Bg5 | Be7 (+0.3) | Bb4 (+0.4) | 658,952 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 Bg5 Be7 e3 O-O Nf3 | b6 (+0.3) | h6 (+0.3) | 38,279 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nc3 e6 e3 Bb4 Qc2 | O-O (+0.4) | c5 (+0.4) | 5,308 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 Nf3 e6 g3 | Be7 (+0.5) | Bb4+ (+0.6) | 245,195 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 g3 e6 Bg2 | Be7 (+0.5) | d5 (+0.5) | 281,618 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 c4 Nf6 g3 e6 Bg2 Be7 Nf3 | O-O (+0.5) | d5 (+0.5) | 55,048 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 c4 e6 g3 | Be7 (+0.5) | Bb4+ (+0.6) | 245,195 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O b3 | d6 (+0.5) | c6 (+0.5) | 29,237 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O c3 | d6 (+0.4) | a5 (+0.4) | 11,144 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 Nf3 Nf6 Bf4 e6 h3 | Be7 (+0.4) | Bd6 (+0.4) | 50,863 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 e3 e6 Be2 | Be7 (+0.4) | Bd6 (+0.5) | 38,320 |
| 0.00 | Dutch Defense | 1800+ | d4 f5 Bf4 Nf6 Nf3 e6 h3 | Be7 (+0.4) | Bd6 (+0.4) | 50,863 |
