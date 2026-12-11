import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getUser } from '@/lib/auth'
import SleepPreference from '@/models/SleepPreference'
import SleepLog from '@/models/SleepLog'
import Notification from '@/models/Notification'
import { createNotification } from '@/lib/notifications'
import { sleepConsistency, shiftDay } from '@/lib/sleep-consistency'

const offsetSchema = z.number().int().min(-840).max(840)
async function handle(req: NextRequest) {
  try {
    const user = await getUser(req)
    if (!user) return NextResponse.json({ message: 'Not authenticated' }, { status: 401 })
    if (user.role !== 'user') return NextResponse.json({ message: 'Member account required' }, { status: 403 })
    const body = await req.json().catch(() => null)
    const schema = req.method === 'PUT'
      ? z.object({ timezoneOffset: offsetSchema, remindersEnabled: z.boolean(), reminderMinute: z.number().int().min(0).max(1439) }).strict()
      : z.object({ timezoneOffset: offsetSchema }).strict()
    const parsed = schema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ message: 'Invalid reminder settings.' }, { status: 400 })
    const local = new Date(Date.now() - parsed.data.timezoneOffset * 60000)
    const today = local.toISOString().slice(0, 10)
    const preference = await SleepPreference.findOneAndUpdate({ userId: user.userId }, {
      $setOnInsert: { userId: user.userId, trackingStart: today },
      ...(req.method === 'PUT' ? { $set: { remindersEnabled: body.remindersEnabled, reminderMinute: body.reminderMinute } } : {}),
    }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).lean()
    const logs = await SleepLog.find({ userId: user.userId }).sort({ day: -1 }).limit(90).lean()
    const start = preference?.trackingStart || logs[logs.length - 1]?.day || today
    if (!preference?.trackingStart) await SleepPreference.updateOne({ userId: user.userId, trackingStart: { $exists: false } }, { $set: { trackingStart: start } })
    const reminderMinute = preference?.reminderMinute ?? 720
    const due = local.getUTCHours() * 60 + local.getUTCMinutes() >= reminderMinute
    const state = sleepConsistency(logs, today, start, due, preference?.goalMinutes ?? 480)
    const missed = state.calendar.filter(day => day.status === 'missed').map(day => day.day)
    let notification = null
    if (req.method === 'POST' && preference?.remindersEnabled !== false && missed.length) {
      const deadlineDay = due ? today : shiftDay(today, -1)
      const dedupKey = 'sleep-reminder:' + deadlineDay
      if (!await Notification.exists({ userId: user.userId, dedupKey })) notification = await createNotification({
        userId: user.userId, dedupKey, title: 'Sleep log reminder', type: 'system', preferenceKey: 'weeklyProgress',
        message: `Missing sleep logs: ${missed.join(', ')}. Add the days you remember to update your journal.`, link: '/sleep',
      })
    }
    return NextResponse.json({ ...state, missed, today, start, due, reminderMinute, remindersEnabled: preference?.remindersEnabled !== false, notification }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return NextResponse.json({ message: 'Could not check sleep reminders.' }, { status: 500 }) }
}
export const POST = handle
export const PUT = handle
