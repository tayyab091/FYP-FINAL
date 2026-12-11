import test, { afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import mongoose from 'mongoose'
import { NextRequest } from 'next/server'
import { createToken } from '../../src/lib/auth'
import User from '../../src/models/User'
import SleepLog from '../../src/models/SleepLog'
import { GET, POST, DELETE } from '../../src/app/api/tracking/sleep/route'
import { sleepBodySchema, sleepDay, formatSleep, recentSleep, sleepCsv, type SleepEntry } from '../../src/lib/sleep'
import SleepPreference from '../../src/models/SleepPreference'
import { GET as goalGET, PUT as goalPUT } from '../../src/app/api/tracking/sleep/goal/route'
import { isProtectedPath, getRoleRestriction } from '../../src/lib/route-access'
import { isDashboardShellPath } from '../../src/lib/shell-routes'
import { POST as reminderPOST } from '../../src/app/api/tracking/sleep/reminders/route'
import Notification from '../../src/models/Notification'

const oldEnv = { ...process.env }
const userId = '000000000000000000000001'
const data = { bedtime: '2026-11-17T23:00:00+05:00', wakeTime: '2026-11-18T07:30:00+05:00', timezoneOffset: -300, quality: 'good', notes: 'Rested' }
afterEach(() => {
  mock.restoreAll()
  for (const key of Object.keys(process.env)) if (!(key in oldEnv)) delete process.env[key]
  Object.assign(process.env, oldEnv)
  global.mongooseCache.conn = null
})
function request(method = 'GET', body?: unknown, role = 'user', query = '') {
  process.env.JWT_SECRET = 'sleep-test-only-secret'
  global.mongooseCache.conn = mongoose
  mock.method(User, 'findById', () => ({ select: () => ({ lean: async () => ({ _id: userId, role, email: 'fixture@test.com', isActive: true }) }) }))
  return new NextRequest('http://localhost/api/tracking/sleep' + query, { method,
    headers: { Authorization: 'Bearer ' + createToken({ userId, role, email: 'fixture@test.com' }) },
    ...(body ? { body: JSON.stringify(body) } : {}) })
}
test('sleep handles midnight and the local wake-up date rather than the UTC date', () => {
  assert.equal(sleepBodySchema.safeParse(data).success, true)
  assert.equal(sleepDay('2026-11-18T01:00:00+05:00', -300), '2026-11-18')
  assert.equal(formatSleep((Date.parse(data.wakeTime) - Date.parse(data.bedtime)) / 60000), '8h 30m')
})
test('sleep rejects reversed dates, overlong sessions, future entries and injected fields', () => {
  for (const change of [{ bedtime: data.wakeTime }, { bedtime: '2026-11-16T01:00:00Z' },
    { wakeTime: '2099-01-01T00:00:00Z' }, { quality: 'unknown' }, { userId: 'someone-else' }, { notes: 'a'.repeat(501) }])
    assert.equal(sleepBodySchema.safeParse({ ...data, ...change }).success, false)
})
test('sleep rejects guests and non-members', async () => {
  assert.equal((await GET(new NextRequest('http://localhost/api/tracking/sleep'))).status, 401)
  assert.equal((await POST(request('POST', data, 'trainer'))).status, 403)
})
test('sleep history is private, limited and scoped to the signed-in user', async () => {
  const req = request()
  mock.method(SleepLog, 'find', (filter: unknown) => {
    assert.deepEqual(filter, { userId })
    return { sort: () => ({ limit: (limit: number) => { assert.equal(limit, 90); return { lean: async () => [] } } }) }
  })
  const response = await GET(req)
  assert.deepEqual(await response.json(), { logs: [] })
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store')
})
test('saving computes duration server-side and upserts one sleep record per user/day', async () => {
  const req = request('POST', data)
  mock.method(SleepLog, 'findOneAndUpdate', (filter: unknown, update: { $set: { durationMinutes: number } }, options: { upsert: boolean }) => {
    assert.deepEqual(filter, { userId, day: '2026-11-18' })
    assert.equal(update.$set.durationMinutes, 510)
    assert.equal(options.upsert, true)
    return { lean: async () => ({ ...data, durationMinutes: 510 }) }
  })
  assert.equal((await POST(req)).status, 200)
})
test('sleep deletion cannot remove another member’s record', async () => {
  const id = '000000000000000000000099'
  const req = request('DELETE', undefined, 'user', '?id=' + id)
  mock.method(SleepLog, 'findOneAndDelete', async (filter: unknown) => {
    assert.deepEqual(filter, { _id: id, userId })
    return null
  })
  assert.equal((await DELETE(req)).status, 404)
})

test('editing cannot update another member’s record or create a replacement', async () => {
  const id = '000000000000000000000099'
  const req = request('POST', { ...data, id })
  mock.method(SleepLog, 'findOneAndUpdate', (filter: unknown, _update: unknown, options: { upsert: boolean }) => {
    assert.deepEqual(filter, { _id: id, userId })
    assert.equal(options.upsert, false)
    return { lean: async () => null }
  })
  assert.equal((await POST(req)).status, 404)
})

test('dedicated sleep route uses the member shell and requires member authentication', () => {
  assert.equal(isProtectedPath('/sleep'), true)
  assert.deepEqual(getRoleRestriction('/sleep')?.roles, ['user'])
  assert.equal(isDashboardShellPath('/sleep'), true)
})

test('sleep report includes exact calendar boundaries and exports safe spreadsheet cells', () => {
  const logs = ['2026-12-01', '2026-12-03', '2026-12-09', '2026-12-10'].map(day => ({ ...data, _id: day, day, durationMinutes: 510, notes: '=HYPERLINK("unsafe")' })) as SleepEntry[]
  const entries = recentSleep(logs, '2026-12-09', 7)
  assert.deepEqual(entries.map(log => log.day), ['2026-12-03', '2026-12-09'])
  assert.match(sleepCsv(entries), /'\=HYPERLINK/)
  assert.match(sleepCsv(entries), /510/)
  assert.equal(sleepCsv([]).split('\r\n').length, 1)
})

test('sleep goals reject guests and other roles', async () => {
  assert.equal((await goalGET(new NextRequest('http://localhost/api/tracking/sleep/goal'))).status, 401)
  assert.equal((await goalPUT(request('PUT', { goalMinutes: 480 }, 'trainer'))).status, 403)
})

test('personal sleep goal loads only the authenticated member preference', async () => {
  const req = request()
  mock.method(SleepPreference, 'findOne', (filter: unknown) => {
    assert.deepEqual(filter, { userId })
    return { lean: async () => ({ goalMinutes: 450 }) }
  })
  assert.deepEqual(await (await goalGET(req)).json(), { goalMinutes: 450 })
})

test('personal sleep goal validates input and saves using the authenticated identity', async () => {
  const req = request('PUT', { goalMinutes: 450 })
  mock.method(SleepPreference, 'findOneAndUpdate', async (filter: unknown, update: unknown) => {
    assert.deepEqual(filter, { userId })
    assert.deepEqual(update, { $set: { goalMinutes: 450 } })
    return {}
  })
  assert.deepEqual(await (await goalPUT(req)).json(), { goalMinutes: 450 })
})

test('personal sleep goal rejects invalid ranges and injected ownership fields', async () => {
  const req = request('PUT', { goalMinutes: 1500, userId: 'someone-else' })
  const lookup = mock.method(SleepPreference, 'findOneAndUpdate', async () => { throw new Error('Must not write') })
  assert.equal((await goalPUT(req)).status, 400)
  assert.equal(lookup.mock.callCount(), 0)
})

test('sleep reminder checks reject guests and invalid timezone data', async () => {
  assert.equal((await reminderPOST(new NextRequest('http://localhost/api/tracking/sleep/reminders', { method: 'POST', body: '{}' }))).status, 401)
  assert.equal((await reminderPOST(request('POST', { timezoneOffset: 9000 }))).status, 400)
})

test('sleep reminders respect the member preference and existing daily notification', async () => {
  const req = request('POST', { timezoneOffset: 0 })
  mock.method(SleepPreference, 'findOneAndUpdate', (filter: unknown) => {
    assert.deepEqual(filter, { userId })
    return { lean: async () => ({ remindersEnabled: true, reminderMinute: 0, trackingStart: '2026-01-01', goalMinutes: 480 }) }
  })
  mock.method(SleepLog, 'find', (filter: unknown) => {
    assert.deepEqual(filter, { userId })
    return { sort: () => ({ limit: () => ({ lean: async () => [] }) }) }
  })
  mock.method(Notification, 'exists', async (filter: { userId: string; dedupKey: string }) => {
    assert.equal(filter.userId, userId)
    assert.match(filter.dedupKey, /^sleep-reminder:/)
    return { _id: 'already-sent' }
  })
  const response = await reminderPOST(req)
  const data = await response.json()
  assert.equal(response.status, 200)
  assert.equal(data.notification, null)
  assert.ok(data.missed.length > 0)
})
