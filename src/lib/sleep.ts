import { z } from 'zod'

export const sleepBodySchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  bedtime: z.string().datetime({ offset: true }),
  wakeTime: z.string().datetime({ offset: true }),
  timezoneOffset: z.number().int().min(-840).max(840),
  quality: z.enum(['restless', 'fair', 'good', 'great']),
  notes: z.string().trim().max(500).default(''),
}).strict().superRefine((value, context) => {
  const duration = (Date.parse(value.wakeTime) - Date.parse(value.bedtime)) / 60000
  if (!Number.isFinite(duration) || duration < 1 || duration > 1440)
    context.addIssue({ code: 'custom', message: 'Wake time must be after bedtime, within 24 hours.' })
  if (Date.parse(value.wakeTime) > Date.now() + 60000)
    context.addIssue({ code: 'custom', message: 'Log sleep after you wake up.' })
})

export function sleepDay(wakeTime: string, timezoneOffset: number) {
  return new Date(Date.parse(wakeTime) - timezoneOffset * 60000).toISOString().slice(0, 10)
}

export function localDateTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

export function formatSleep(minutes: number) {
  const rounded = Math.round(minutes)
  return `${Math.floor(rounded / 60)}h ${rounded % 60}m`
}

export function recentSleep(logs: SleepEntry[], today: string, days: number) {
  const start = new Date(today + 'T12:00:00Z')
  start.setUTCDate(start.getUTCDate() - days + 1)
  const first = start.toISOString().slice(0, 10)
  return logs.filter(log => log.day >= first && log.day <= today)
}

export function sleepCsv(logs: SleepEntry[]) {
  const cell = (value: string | number) => {
    const text = String(value)
    const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text
    return '"' + safe.replace(/"/g, '""') + '"'
  }
  return ['Wake-up day,Bedtime (UTC),Wake time (UTC),Minutes,Quality,Notes',
    ...logs.map(log => [log.day, log.bedtime, log.wakeTime, Math.round(log.durationMinutes), log.quality, log.notes].map(cell).join(','))].join('\r\n')
}

export interface SleepEntry {
  _id: string
  day: string
  bedtime: string
  wakeTime: string
  durationMinutes: number
  timezoneOffset: number
  quality: 'restless' | 'fair' | 'good' | 'great'
  notes: string
}
