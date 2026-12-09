import { NextRequest, NextResponse } from 'next/server'
import { getUser } from '@/lib/auth'
import { connectDB } from '@/lib/mongodb'
import SleepPreference from '@/models/SleepPreference'
import { z } from 'zod'

const schema = z.object({ goalMinutes: z.number().int().min(240).max(720) }).strict()

async function handle(req: NextRequest, save: boolean) {
  try {
    const user = await getUser(req)
    if (!user) return NextResponse.json({ message: 'Not authenticated' }, { status: 401 })
    if (user.role !== 'user') return NextResponse.json({ message: 'Member account required' }, { status: 403 })
    if (save) {
      const parsed = schema.safeParse(await req.json().catch(() => null))
      if (!parsed.success) return NextResponse.json({ message: 'Choose a goal between 4 and 12 hours.' }, { status: 400 })
      await connectDB()
      await SleepPreference.findOneAndUpdate({ userId: user.userId }, { $set: parsed.data }, { upsert: true, returnDocument: 'after', runValidators: true })
      return NextResponse.json(parsed.data)
    }
    await connectDB()
    const preference = await SleepPreference.findOne({ userId: user.userId }).lean()
    return NextResponse.json({ goalMinutes: preference?.goalMinutes ?? 480 }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch { return NextResponse.json({ message: 'Could not load or save your sleep goal. Try again.' }, { status: 500 }) }
}
export const GET = (req: NextRequest) => handle(req, false)
export const PUT = (req: NextRequest) => handle(req, true)
