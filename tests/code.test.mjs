import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RED, BLUE } from '../src/lib/key.js'
import {
  encodeShareCode,
  decodeShareCode,
  partnerRole,
  boardChar,
  normalizeBoardChar,
} from '../src/lib/code.js'

test('key is 9 characters plus a hyphen', () => {
  const code = encodeShareCode({ seed: 1, assassins: 1, starter: RED, creator: RED, board: 1 })
  assert.match(code, /^[0-9A-Z]{4}-[0-9A-Z]{5}$/)
  assert.equal(code.replace('-', '').length, 9)
})

test('round-trip preserves every field', () => {
  const cases = [
    { mode: 'duel', seed: 0, assassins: 1, starter: RED, creator: RED, turns: 9, board: 0 },
    { mode: 'solo', seed: 0x3fffff, assassins: 5, starter: BLUE, creator: BLUE, turns: 15, board: 31 },
    { mode: 'duo', seed: 987654, assassins: 3, starter: BLUE, creator: RED, turns: 5, board: 12 },
  ]
  for (const payload of cases) {
    assert.deepEqual(decodeShareCode(encodeShareCode(payload)), payload)
  }
})

test('duel is the default mode with 9 turns', () => {
  const code = encodeShareCode({ seed: 5, assassins: 1, starter: RED, creator: RED, board: 1 })
  const payload = decodeShareCode(code)
  assert.equal(payload.mode, 'duel')
  assert.equal(payload.turns, 9)
})

test('input is forgiving: lowercase, spaces, missing hyphen, O/I/L', () => {
  const code = encodeShareCode({ seed: 424, assassins: 2, starter: RED, creator: BLUE, board: 3 })
  assert.deepEqual(decodeShareCode(code.toLowerCase()), decodeShareCode(code))
  assert.deepEqual(decodeShareCode(code.replace('-', ' ')), decodeShareCode(code))
  assert.deepEqual(decodeShareCode(code.replace('-', '')), decodeShareCode(code))
})

test('a typo fails the check character instead of dealing a wrong board', () => {
  const code = encodeShareCode({ seed: 777, assassins: 1, starter: RED, creator: RED, board: 2 })
  const raw = code.replace('-', '')
  for (const pos of [0, 3, 5]) {
    const replacement = raw[pos] === 'A' ? 'B' : 'A'
    const broken = raw.slice(0, pos) + replacement + raw.slice(pos + 1)
    assert.throws(() => decodeShareCode(broken), /check/)
  }
  assert.throws(() => decodeShareCode('SHORT'))
})

test('board character is the last character and selects the board', () => {
  const base = { seed: 777, assassins: 1, starter: RED, creator: RED }
  const a = encodeShareCode({ ...base, board: 1 })
  const b = encodeShareCode({ ...base, board: 2 })
  assert.equal(a.slice(0, -1), b.slice(0, -1))
  assert.notEqual(a.at(-1), b.at(-1))
  assert.equal(boardChar(1), '1')
  assert.equal(normalizeBoardChar('b'), 11)
  assert.equal(normalizeBoardChar('o'), 0)
  assert.throws(() => normalizeBoardChar(''))
  assert.throws(() => normalizeBoardChar('AB'))
})

test('partner role is the opposite of the creator', () => {
  assert.equal(partnerRole({ creator: RED }), BLUE)
  assert.equal(partnerRole({ creator: BLUE }), RED)
})
