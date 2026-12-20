// Share key: 9 characters, e.g. "K7Q2-9XB4M".
//
// The first 8 characters are the base code. They pack everything a
// second phone needs: format version, mode, 22-bit base seed,
// assassin count (1-5), starting/target team, creator's role, and
// the turn limit. The 8th character is a check character so a typo
// fails loudly. The 9th character picks the board: same base code +
// same board character always deals the same board, so playing game
// after game only needs one new character, not a new code.
// Stateless: no server, the board is regenerated from the key.

import { RED, BLUE, otherTeam, validateAssassins } from './key.js'

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ' // Crockford base32
const VERSION = 3
export const MODES = { duel: 0, solo: 1, duo: 2 }
export const FIRST_BOARD = 1 // board character '1'
export const MIN_TURNS = 5
export const MAX_TURNS = 15
export const DEFAULT_TURNS = 9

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

export function validateTurns(turns) {
  if (!Number.isInteger(turns) || turns < MIN_TURNS || turns > MAX_TURNS) {
    throw new Error(`turns must be an integer from ${MIN_TURNS} to ${MAX_TURNS}`)
  }
}

export function encodeShareCode({
  mode = 'duel',
  seed,
  assassins,
  starter,
  creator,
  turns = DEFAULT_TURNS,
  board,
}) {
  validateAssassins(assassins)
  validateTurns(turns)
  if (!(mode in MODES)) throw new Error(`unknown mode: ${mode}`)
  if (!Number.isInteger(seed) || seed < 0 || seed > 0x3fffff) {
    throw new Error('seed must be a 22-bit integer')
  }
  if (!Number.isInteger(board) || board < 0 || board > 31) {
    throw new Error('board must be a character value from 0 to 31')
  }
  // Arithmetic packing (bitwise ops would truncate the seed).
  const value =
    VERSION +
    MODES[mode] * 4 +
    (assassins - 1) * 16 +
    (starter === BLUE ? 1 : 0) * 128 +
    (creator === BLUE ? 1 : 0) * 256 +
    (turns - MIN_TURNS) * 512 +
    seed * 8192
  const chars = []
  for (let i = 6; i >= 0; i--) {
    chars.push(ALPHABET[Math.floor(value / 32 ** i) % 32])
  }
  const check = chars.reduce((sum, c) => sum + ALPHABET.indexOf(c), 0) % 32
  chars.push(ALPHABET[check])
  chars.push(ALPHABET[board])
  return `${chars.slice(0, 4).join('')}-${chars.slice(4).join('')}`
}

export function decodeShareCode(input) {
  const normalized = normalize(input)
  if (normalized.length !== 9) {
    throw new Error('key must be 9 characters')
  }
  const chars = normalized.split('')
  for (const c of chars) {
    if (!ALPHABET.includes(c)) throw new Error(`invalid character: ${c}`)
  }
  const check = chars
    .slice(0, 7)
    .reduce((sum, c) => sum + ALPHABET.indexOf(c), 0) % 32
  if (ALPHABET[check] !== chars[7]) {
    throw new Error('check character mismatch - check the key')
  }
  let value = 0
  for (let i = 0; i < 7; i++) {
    value += ALPHABET.indexOf(chars[i]) * 32 ** (6 - i)
  }
  const version = value % 4
  if (version !== VERSION) {
    throw new Error('unsupported key version - update the app')
  }
  const modeValue = Math.floor(value / 4) % 4
  const mode = Object.keys(MODES).find((key) => MODES[key] === modeValue)
  if (!mode) throw new Error('unsupported mode in key')
  const payload = {
    mode,
    seed: Math.floor(value / 8192) % 0x400000,
    assassins: (Math.floor(value / 16) % 8) + 1,
    starter: Math.floor(value / 128) % 2 === 1 ? BLUE : RED,
    creator: Math.floor(value / 256) % 2 === 1 ? BLUE : RED,
    turns: (Math.floor(value / 512) % 16) + MIN_TURNS,
    board: ALPHABET.indexOf(chars[8]),
  }
  validateAssassins(payload.assassins)
  validateTurns(payload.turns)
  return payload
}

// The partner joining a Duel or Duo key gets the opposite role.
export function partnerRole(payload) {
  return otherTeam(payload.creator)
}
