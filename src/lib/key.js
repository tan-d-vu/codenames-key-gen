// Duel key generation.
//
// A board is 25 cells, each one of:
//   'R' red agent, 'B' blue agent, 'N' bystander, 'X' assassin.
// The starting team has 9 agents, the other team 8, there are
// `assassins` assassins, and bystanders fill the rest (8 - assassins).

export const RED = 'RED'
export const BLUE = 'BLUE'

export function otherTeam(team) {
  return team === RED ? BLUE : RED
}

function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function validateAssassins(assassins) {
  if (!Number.isInteger(assassins) || assassins < 1 || assassins > 5) {
    throw new Error('assassins must be an integer from 1 to 5')
  }
}

export function generateLayout({ seed, starter, assassins }) {
  validateAssassins(assassins)
  if (starter !== RED && starter !== BLUE) {
    throw new Error('starter must be RED or BLUE')
  }
  const starterCell = starter === RED ? 'R' : 'B'
  const otherCell = starter === RED ? 'B' : 'R'
  const deck = [
    ...Array(9).fill(starterCell),
    ...Array(8).fill(otherCell),
    ...Array(assassins).fill('X'),
    ...Array(8 - assassins).fill('N'),
  ]
  const rng = mulberry32(seed)
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = deck[i]
    deck[i] = deck[j]
    deck[j] = tmp
  }
  return deck
}

export function countLayout(layout) {
  const counts = { R: 0, B: 0, N: 0, X: 0 }
  for (const cell of layout) counts[cell] += 1
  return counts
}

// The view one player may see: own agents visible, opponent agents
// masked as bystanders, assassins visible to the clue-giver.
export function deriveView(layout, role) {
  const own = role === RED ? 'R' : 'B'
  return layout.map((cell) => {
    if (cell === 'X' || cell === 'N') return cell
    return cell === own ? cell : 'N'
  })
}

export function randomSeed() {
  const buf = new Uint32Array(1)
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf)
    return buf[0] & 0xffffff
  }
  return Math.floor(Math.random() * 0x1000000)
}

// Base seed carried by the share code (16-bit; the board character
// below expands it, so the code stays short).
export function randomBaseSeed() {
  return randomSeed() & 0xffff
}

// The board actually played is picked by one character (0-31) on top
// of the base seed: same code + same character = same board, on both
// phones, with no new code to share.
export function deriveBoardSeed(baseSeed, boardValue) {
  let h = (baseSeed >>> 0) ^ Math.imul(boardValue + 1, 0x9e3779b9)
  h = Math.imul(h ^ (h >>> 16), 0x21f0aaad)
  h = Math.imul(h ^ (h >>> 15), 0x735a2d97)
  return (h ^ (h >>> 15)) >>> 0
}
