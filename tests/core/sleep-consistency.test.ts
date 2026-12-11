import test from 'node:test'
import assert from 'node:assert/strict'
import { sleepConsistency, shiftDay } from '../../src/lib/sleep-consistency'

test('sleep calendar handles month boundaries, pending today and untracked days', () => {
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28')
  const state = sleepConsistency([], '2026-12-11', '2026-12-10', false)
  assert.equal(state.calendar.at(-1)?.status, 'pending')
  assert.equal(state.calendar.at(-2)?.status, 'missed')
  assert.equal(state.calendar.at(-3)?.status, 'untracked')
  assert.equal(sleepConsistency([], '2026-12-11', '2026-12-10', true).calendar.at(-1)?.status, 'missed')
})
test('logging and goal streaks differ, deduplicate dates and recover after backfilling', () => {
  const logs = [{ day: '2026-12-09', durationMinutes: 500 }, { day: '2026-12-10', durationMinutes: 400 }]
  const state = sleepConsistency(logs, '2026-12-11', '2026-12-01', false)
  assert.deepEqual(state.logging, { current: 2, best: 2 })
  assert.deepEqual(state.goal, { current: 0, best: 1 })
  assert.equal(sleepConsistency([...logs, { day: '2026-12-11', durationMinutes: 480 }], '2026-12-11', '2026-12-01', true).logging.current, 3)
  assert.equal(sleepConsistency(logs, '2026-12-12', '2026-12-01', false).logging.current, 0)
})
