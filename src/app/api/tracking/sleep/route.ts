import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import { sleepBodySchema, sleepDay } from '@/lib/sleep'
import SleepLog from '@/models/SleepLog'

export async function GET(req: NextRequest) {
  try {
    const user = await getUser(req)
    if (!user) return NextResponse.json({ message: 'Not authenticated' }, { status: 401 })
    if (user.role !== 'user') return NextResponse.json({ message: 'Member account required' }, { status: 403 })
    await connectDB()
    const logs = await SleepLog.find({ userId: user.userId }).sort({ day: -1 }).limit(90).lean()
    return NextResponse.json({ logs }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return NextResponse.json({ message: 'Could not load sleep history.' }, { status: 500 }) }
}

export async function POST(req: NextRequest) {
  try {
    const user = await getUser(req)
    if (!user) return NextResponse.json({ message: 'Not authenticated' }, { status: 401 })
    if (user.role !== 'user') return NextResponse.json({ message: 'Member account required' }, { status: 403 })
    let body: unknown
    try { body = await req.json() } catch { return NextResponse.json({ message: 'Invalid request.' }, { status: 400 }) }
    const parsed = sleepBodySchema.safeParse(body)
    if (!parsed.success) return NextResponse.json({ message: parsed.error.issues[0].message }, { status: 400 })
    const data = parsed.data
    const { id, ...fields } = data
    const day = sleepDay(data.wakeTime, data.timezoneOffset)
    const durationMinutes = (Date.parse(data.wakeTime) - Date.parse(data.bedtime)) / 60000
    await connectDB()
    const log = await SleepLog.findOneAndUpdate(id ? { _id: id, userId: user.userId } : { userId: user.userId, day },
      { $set: { ...fields, day, durationMinutes }, $setOnInsert: { userId: user.userId } },
      { upsert: !id, new: true, runValidators: true }).lean()
    if (!log) return NextResponse.json({ message: 'Sleep log not found.' }, { status: 404 })
    return NextResponse.json({ log })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 11000)
      return NextResponse.json({ message: 'A sleep log already exists for that wake-up day. Edit that entry instead.' }, { status: 409 })
    return NextResponse.json({ message: 'Could not save sleep log. Please try again.' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await getUser(req)
    if (!user) return NextResponse.json({ message: 'Not authenticated' }, { status: 401 })
    if (user.role !== 'user') return NextResponse.json({ message: 'Member account required' }, { status: 403 })
    const id = req.nextUrl.searchParams.get('id') || ''
    if (!/^[a-f\d]{24}$/i.test(id)) return NextResponse.json({ message: 'Invalid sleep log.' }, { status: 400 })
    await connectDB()
    const deleted = await SleepLog.findOneAndDelete({ _id: id, userId: user.userId })
    if (!deleted) return NextResponse.json({ message: 'Sleep log not found.' }, { status: 404 })
    return NextResponse.json({ success: true })
  } catch { return NextResponse.json({ message: 'Could not delete sleep log.' }, { status: 500 }) }
}
