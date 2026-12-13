import { describe, expect, it } from 'vitest'
import { givesAway } from './giveAway'

// Real notes from the opening data (src/data/<id>.notes.json), each tested against a move you could be asked for
// next. A note gives the move away when it names it: its SAN, its destination square as a word, or for castling
// any castling word (review of easier-learning, F1).

/** Italian 4.c3 (1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3); 5.d4 follows. */
const GIUOCO_C3 = 'The classical Giuoco Piano: White prepares d4 to build a big pawn centre that will kick the c5 bishop off its diagonal.'
/** Ruy Lopez 5.O-O after 3…a6 4.Ba4 d6; c3 and d4 follow. */
const RUY_CASTLES = 'White castles calmly, leaving the c6 knight pinned and preparing to build a strong centre with c3 and d4.'
/** Italian 1.e4. */
const E4 = 'White grabs space in the centre and opens lines for the queen and the light-squared bishop, the most popular way to start the game.'
/** Italian 3.Bc4. */
const BC4 = "This is the Italian Game: the bishop aims at f7, the weakest point in Black's camp, and clears the way for quick castling."
/** Italian 4.Ng5 (the Knight Attack); 5.exd5 and 6.Nxf7 follow in the Fried Liver. */
const NG5 = "The Knight Attack: knight and bishop now both hit f7, threatening Nxf7 to fork Black's queen and rook, so Black must react at once."
/** King's Pawn Game 4…Nf6 (1.e4 e5 2.d4 exd4 3.Qxd4 Nc6 4.Qc4 Nf6); after 5.e5? the punish is 5…Nxe5. */
const KP_NF6 = "Black develops with pressure on e4, and …Ne5 or …d5 can soon hit White's queen on c4 to gain even more time."
/** Italian 5.exd5 (1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5). */
const EXD5 = 'White takes the pawn, and now the d5 pawn attacks the c6 knight, so Black must deal with that threat before winning anything back.'

describe('givesAway: whether a note names the move you are asked for', () => {
  it('names a pawn move by its SAN, as in "prepares d4" before 5.d4', () => {
    expect(givesAway(GIUOCO_C3, { san: 'd4', to: 'd4' })).toBe(true)
    expect(givesAway(RUY_CASTLES, { san: 'c3', to: 'c3' })).toBe(true)
    expect(givesAway(RUY_CASTLES, { san: 'd4', to: 'd4' })).toBe(true)
  })

  it('does not name a move it does not mention', () => {
    expect(givesAway(E4, { san: 'Nf3', to: 'f3' })).toBe(false)
    expect(givesAway(GIUOCO_C3, { san: 'Nf3', to: 'f3' })).toBe(false)
    expect(givesAway(NG5, { san: 'exd5', to: 'd5' })).toBe(false)
  })

  it('names a capture by its SAN, without a check sign, or by the square it lands on', () => {
    expect(givesAway(NG5, { san: 'Nxf7', to: 'f7' })).toBe(true)
    expect(givesAway('Bxf7+ wins a pawn with check.', { san: 'Bxf7+', to: 'f7' })).toBe(true)
    expect(givesAway('Qxf7# ends it.', { san: 'Qxf7#', to: 'f7' })).toBe(true)
    expect(givesAway(EXD5, { san: 'dxc6', to: 'c6' })).toBe(true) // "the c6 knight": its square
    expect(givesAway('White trades on d5 for open lines.', { san: 'exd5', to: 'd5' })).toBe(true)
  })

  it('names a piece move by the same piece to the same square in another SAN form', () => {
    expect(givesAway(KP_NF6, { san: 'Nxe5', to: 'e5' })).toBe(true) // "…Ne5"
    expect(givesAway('White regroups with Nd2 and c3.', { san: 'Nbd2', to: 'd2' })).toBe(true)
    expect(givesAway('Rxe1+ would trade rooks.', { san: 'Rfe1', to: 'e1' })).toBe(true)
    // Another piece to that square is another move.
    expect(givesAway(KP_NF6, { san: 'Bxe5', to: 'e5' })).toBe(false)
    expect(givesAway('The Ne5 jump is the threat.', { san: 'Qe5', to: 'e5' })).toBe(false)
  })

  it('takes a square or a SAN only as a word of its own', () => {
    expect(givesAway('After 5.d4 the centre opens.', { san: 'd4', to: 'd4' })).toBe(true)
    expect(givesAway('Black answers 5…d5 at once.', { san: 'd5', to: 'd5' })).toBe(true)
    // c4 inside "Bc4" is the bishop's move, not the pawn's square as a word.
    expect(givesAway('The Bc4 bishop eyes f7.', { san: 'c4', to: 'c4' })).toBe(false)
    expect(givesAway('Pressure on the long diagonal.', { san: 'Bb2', to: 'b2' })).toBe(false)
  })

  it('names castling by O-O, 0-0 or a word starting "castl", in any case', () => {
    expect(givesAway(BC4, { san: 'O-O', to: 'g1' })).toBe(true)
    expect(givesAway(RUY_CASTLES, { san: 'O-O', to: 'g8' })).toBe(true)
    expect(givesAway('Castling next keeps the king safe.', { san: 'O-O', to: 'g1' })).toBe(true)
    expect(givesAway('Then O-O-O and the attack starts.', { san: 'O-O-O', to: 'c1' })).toBe(true)
    expect(givesAway('Then 0-0 and the rook joins in.', { san: 'O-O+', to: 'g1' })).toBe(true)
    expect(givesAway('White plans o-o soon.', { san: 'O-O', to: 'g1' })).toBe(true)
    expect(givesAway(E4, { san: 'O-O', to: 'g1' })).toBe(false)
  })

  it('a castling word gives away only castling', () => {
    expect(givesAway(BC4, { san: 'Nf3', to: 'f3' })).toBe(false)
  })
})
