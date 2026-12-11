'use client'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Check, Minus } from 'lucide-react'
import { formatSleep, type SleepEntry } from '@/lib/sleep'

export function SleepCalendar({ logs, today, start, due, onFill }: { logs: SleepEntry[]; today: string; start: string; due: boolean; onFill: (day: string) => void }) {
  const [month, setMonth] = useState(today.slice(0, 7))
  const first = new Date(month + '-01T12:00:00Z')
  const year = first.getUTCFullYear(), monthIndex = first.getUTCMonth()
  const count = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  const padding = (first.getUTCDay() + 6) % 7
  const move = (offset: number) => setMonth(new Date(Date.UTC(year, monthIndex + offset, 1)).toISOString().slice(0, 7))
  const minDay = new Date(Date.parse(today + 'T12:00:00Z') - 89 * 86400000).toISOString().slice(0, 10)
  const minMonth = minDay.slice(0, 7)
  const colors: Record<string, string> = {
    logged: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-200',
    missed: 'border-rose-500/35 bg-rose-500/10 text-rose-800 hover:bg-rose-500/20 dark:text-rose-200',
    pending: 'border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-200',
    untracked: 'border-transparent bg-muted/40 text-muted-foreground',
    future: 'border-transparent text-muted-foreground/40',
  }
  return <section aria-label="Sleep calendar" className="rounded-2xl border border-border p-3 sm:p-5">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h4 aria-live="polite" className="text-lg font-bold">{first.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h4><p className="mt-1 text-xs text-muted-foreground">Select a day to log or edit your sleep.</p></div><div className="flex gap-1"><button aria-label="Previous sleep month" disabled={month <= minMonth} onClick={() => move(-1)} className="rounded-lg border border-border p-2 disabled:opacity-30"><ChevronLeft className="size-4" /></button><button onClick={() => setMonth(today.slice(0, 7))} className="rounded-lg border border-border px-3 text-xs font-semibold">This month</button><button aria-label="Next sleep month" disabled={month >= today.slice(0, 7)} onClick={() => move(1)} className="rounded-lg border border-border p-2 disabled:opacity-30"><ChevronRight className="size-4" /></button></div></div>
    <div className="grid grid-cols-7 gap-1 sm:gap-2">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <div key={day} className="pb-2 text-center text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:text-xs">{day}</div>)}
      {Array.from({ length: padding }, (_, i) => <div key={'pad-' + i} aria-hidden />)}
      {Array.from({ length: count }, (_, i) => {
        const day = month + '-' + String(i + 1).padStart(2, '0')
        const log = logs.find(entry => entry.day === day)
        const status = day > today ? 'future' : log ? 'logged' : day < start || day < minDay ? 'untracked' : day === today && !due ? 'pending' : 'missed'
        const label = log ? formatSleep(log.durationMinutes) : status === 'missed' ? 'Missed' : status === 'pending' ? 'Due' : ''
        return <button key={day} type="button" disabled={status === 'future' || status === 'untracked'} aria-label={day + ': ' + status} aria-current={day === today ? 'date' : undefined} title={day + ': ' + (label || status)} onClick={() => onFill(day)} className={'flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-xl border py-2 transition focus-visible:outline-2 focus-visible:outline-primary sm:min-h-20 ' + colors[status] + (day === today ? ' ring-2 ring-primary ring-offset-2 ring-offset-background' : '')}>
          <span className="text-sm font-bold sm:text-base">{i + 1}</span><span className="text-[9px] sm:text-xs">{log ? <><Check className="mx-auto size-3 sm:hidden" /><span className="hidden sm:inline">{label}</span></> : label || <Minus className="size-3 opacity-40" />}</span>
        </button>
      })}
    </div>
    <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">{[['bg-emerald-500', 'Logged'], ['bg-rose-500', 'Missed'], ['bg-amber-500', 'Pending'], ['bg-muted-foreground/30', 'Untracked']].map(([color, label]) => <span key={label} className="inline-flex items-center gap-1.5"><span className={'size-2 rounded-full ' + color} />{label}</span>)}</div>
    <p className="mt-3 text-xs text-muted-foreground">Today is outlined. Reminders cover the last 28 days; calendar history uses your latest 90 entries.</p>
  </section>
}
