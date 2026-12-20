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

function shuffled(items, seed) {
  const arr = [...items]
  const rng = mulberry32(seed)
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

// Duo Co-op paired key. Each cell is a pair [sideA, sideB] of
// 'T' target, 'X' assassin, 'N' bystander, built so that:
// - each side has 9 targets, 3 of them shared (15 unique targets)
// - each side has `assassins` assassins, exactly 1 shared
// - with 2+ assassins, each side has 1 target that is the other
//   side's assassin (cross-danger); the rest are side-only assassins
// Extra assassins only ever replace bystanders, like other modes.
export function generateDuoLayout({ seed, assassins }) {
  validateAssassins(assassins)
  const cross = assassins >= 2 ? 1 : 0
  const sideOnly = assassins >= 2 ? assassins - 2 : 0
  const rep = (pair, n) => Array.from({ length: n }, () => [...pair])
  const pairs = [
    ...rep(['T', 'T'], 3),
    ...rep(['T', 'N'], 6 - cross),
    ...rep(['T', 'X'], cross),
    ...rep(['N', 'T'], 6 - cross),
    ...rep(['X', 'T'], cross),
    ['X', 'X'],
    ...rep(['X', 'N'], sideOnly),
    ...rep(['N', 'X'], sideOnly),
  ]
  pairs.push(...rep(['N', 'N'], 25 - pairs.length))
  return shuffled(pairs, seed)
}

export function countDuoSide(layout, sideIndex) {
  const counts = { T: 0, X: 0, N: 0 }
  for (const pair of layout) counts[pair[sideIndex]] += 1
  return counts
}

// One side of a Duo key: targets green ('G'), assassins and
// bystanders as usual.
export function deriveDuoView(layout, side) {
  const idx = side === 'A' ? 0 : 1
  return layout.map((pair) => (pair[idx] === 'T' ? 'G' : pair[idx]))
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

// Base seed carried by the share key (22-bit; the board character
// below expands it, so the key stays short).
export function randomBaseSeed() {
  return randomSeed() & 0x3fffff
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
