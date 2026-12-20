import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  RED,
  BLUE,
  generateLayout,
  countLayout,
  deriveView,
  deriveBoardSeed,
} from '../src/lib/key.js'

test('counts match starter and assassin config', () => {
  for (const starter of [RED, BLUE]) {
    for (const assassins of [1, 3, 5]) {
      for (let seed = 1; seed <= 50; seed++) {
        const layout = generateLayout({ seed, starter, assassins })
        assert.equal(layout.length, 25)
        const counts = countLayout(layout)
        assert.equal(counts[starter === RED ? 'R' : 'B'], 9)
        assert.equal(counts[starter === RED ? 'B' : 'R'], 8)
        assert.equal(counts.X, assassins)
        assert.equal(counts.N, 8 - assassins)
      }
    }
  }
})

test('same seed regenerates the same board', () => {
  const a = generateLayout({ seed: 123456, starter: RED, assassins: 2 })
  const b = generateLayout({ seed: 123456, starter: RED, assassins: 2 })
  assert.deepEqual(a, b)
  const c = generateLayout({ seed: 123457, starter: RED, assassins: 2 })
  assert.notDeepEqual(a, c)
})

test('board character picks a different, reproducible board', () => {
  const a = generateLayout({ seed: deriveBoardSeed(777, 1), starter: RED, assassins: 1 })
  const b = generateLayout({ seed: deriveBoardSeed(777, 1), starter: RED, assassins: 1 })
  const c = generateLayout({ seed: deriveBoardSeed(777, 2), starter: RED, assassins: 1 })
  assert.deepEqual(a, b)
  assert.notDeepEqual(a, c)
})

test('rejects out-of-range assassin counts', () => {
  assert.throws(() => generateLayout({ seed: 1, starter: RED, assassins: 0 }))
  assert.throws(() => generateLayout({ seed: 1, starter: RED, assassins: 6 }))
})

test('view masks opponent agents but keeps assassins', () => {
  const layout = generateLayout({ seed: 42, starter: BLUE, assassins: 1 })
  const redView = deriveView(layout, RED)
  const counts = countLayout(layout)
  assert.equal(redView.filter((c) => c === 'R').length, counts.R)
  assert.equal(redView.filter((c) => c === 'B').length, 0)
  assert.equal(redView.filter((c) => c === 'X').length, counts.X)
  // The two views combined must rebuild the true board.
  const blueView = deriveView(layout, BLUE)
  const rebuilt = layout.map((cell, i) => {
    if (cell === 'R') return redView[i]
    if (cell === 'B') return blueView[i]
    return redView[i]
  })
  assert.deepEqual(rebuilt, layout)
})
