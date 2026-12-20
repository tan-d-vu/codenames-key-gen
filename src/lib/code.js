// Share key for a Duel game: 7 characters, e.g. "K7Q2-9XB".
//
// The first 6 characters are the base code. They pack everything the
// partner's phone needs: format version, mode, 16-bit base seed,
// assassin count (1-5), starting team, and the creator's role. The
// 6th character is a check character so a typo fails loudly.
// The 7th character picks the board: same base code + same board
// character always deals the same board, so playing game after game
// only needs one new character, not a new code.
// Stateless: no server, the board is regenerated from the key.

import { RED, BLUE, otherTeam, validateAssassins } from './key.js'

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford base32
const VERSION = 1
const MODE_DUEL = 0
export const FIRST_BOARD = 1 // board character '1'

function normalize(input) {
  return String(input)
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '')
}

export function boardChar(boardValue) {
  return ALPHABET[boardValue]
}

export function normalizeBoardChar(input) {
  const chars = normalize(input)
  if (chars.length !== 1 || !ALPHABET.includes(chars)) {
    throw new Error('enter one character (0-9, A-Z)')
  }
  return ALPHABET.indexOf(chars)
}

export function encodeShareCode({ seed, assassins, starter, creator, board }) {
  validateAssassins(assassins)
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffff) {
    throw new Error('seed must be a 16-bit integer')
  }
  if (!Number.isInteger(board) || board < 0 || board > 31) {
    throw new Error('board must be a character value from 0 to 31')
  }
  // Arithmetic packing (bitwise ops would truncate the seed).
  const value =
    VERSION +
    MODE_DUEL * 4 +
    (assassins - 1) * 16 +
    (starter === BLUE ? 1 : 0) * 128 +
    (creator === BLUE ? 1 : 0) * 256 +
    seed * 512
  const chars = []
  for (let i = 4; i >= 0; i--) {
    chars.push(ALPHABET[Math.floor(value / 32 ** i) % 32])
  }
  const check = chars.reduce((sum, c) => sum + ALPHABET.indexOf(c), 0) % 32
  chars.push(ALPHABET[check])
  chars.push(ALPHABET[board])
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`
}

export function decodeShareCode(input) {
  const normalized = normalize(input)
  if (normalized.length !== 7) {
    throw new Error('key must be 7 characters')
  }
  const chars = normalized.split('')
  for (const c of chars) {
    if (!ALPHABET.includes(c)) throw new Error(`invalid character: ${c}`)
  }
  const check = chars
    .slice(0, 5)
    .reduce((sum, c) => sum + ALPHABET.indexOf(c), 0) % 32
  if (ALPHABET[check] !== chars[5]) {
    throw new Error('check character mismatch - check the key')
  }
  let value = 0
  for (let i = 0; i < 5; i++) {
    value += ALPHABET.indexOf(chars[i]) * 32 ** (4 - i)
  }
  const version = value % 4
  if (version !== VERSION) {
    throw new Error('unsupported key version - update the app')
  }
  const mode = Math.floor(value / 4) % 4
  if (mode !== MODE_DUEL) {
    throw new Error('unsupported mode in key')
  }
  const payload = {
    seed: Math.floor(value / 512) % 0x10000,
    assassins: (Math.floor(value / 16) % 8) + 1,
    starter: Math.floor(value / 128) % 2 === 1 ? BLUE : RED,
    creator: Math.floor(value / 256) % 2 === 1 ? BLUE : RED,
    board: ALPHABET.indexOf(chars[6]),
  }
  validateAssassins(payload.assassins)
  return payload
}

// The partner joining with a key always gets the opposite role.
export function partnerRole(payload) {
  return otherTeam(payload.creator)
}
