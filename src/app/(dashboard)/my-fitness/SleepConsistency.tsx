'use client'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { sleepConsistency } from '@/lib/sleep-consistency'
import type { SleepEntry } from '@/lib/sleep'
import { SleepCalendar } from './SleepCalendar'

type State = ReturnType<typeof sleepConsistency> & { missed: string[]; today: string; start: string; due: boolean; reminderMinute: number; remindersEnabled: boolean }
export function SleepConsistency({ logs, onFill }: { logs: SleepEntry[]; onFill: (day: string) => void }) {
  const [state, setState] = useState<State | null>(null)
  const [error, setError] = useState('')
  const [enabled, setEnabled] = useState(true)
  const [time, setTime] = useState('12:00')
  const [metric, setMetric] = useState<'logging' | 'goal'>('logging')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const check = async () => {
      try {
        const response = await fetch('/api/tracking/sleep/reminders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ timezoneOffset: new Date().getTimezoneOffset() }), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]) })
        if (!response.ok) throw new Error('Could not load reminders. Refresh to retry.')
        const data = await response.json()
        if (!controller.signal.aborted) {
          if (data.notification) toast.warning(data.notification.title, { id: data.notification._id, description: data.notification.message, duration: 10000 })
          setState(data); setEnabled(data.remindersEnabled)
          setTime(String(Math.floor(data.reminderMinute / 60)).padStart(2, '0') + ':' + String(data.reminderMinute % 60).padStart(2, '0'))
          setError('')
        }
      } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not load reminders') }
    }
    void check()
    const timer = setInterval(() => void check(), 60000)
    return () => { controller.abort(); clearInterval(timer) }
  }, [logs])
  const save = async () => {
    setBusy(true)
    try {
      const [hours, minutes] = time.split(':').map(Number)
      const response = await fetch('/api/tracking/sleep/reminders', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ timezoneOffset: new Date().getTimezoneOffset(), remindersEnabled: enabled, reminderMinute: hours * 60 + minutes }) })
      if (!response.ok) throw new Error('Could not save reminders')
      setState(await response.json()); toast.success('Sleep reminders saved')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not save reminders') }
    finally { setBusy(false) }
  }
  if (!state) return <p role="status" className="text-sm text-muted-foreground">{error || 'Checking sleep consistency…'}</p>
  return <section aria-label="Sleep reminders and streaks" className="space-y-5 rounded-2xl border border-border bg-card p-6">
    <h3 className="text-lg font-bold">Stay consistent</h3>
    {error && <p role="alert">{error}</p>}
    {state.missed.length > 0 ? <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm"><p className="font-bold text-rose-700 dark:text-rose-300">{state.missed.length} sleep {state.missed.length === 1 ? 'log needs' : 'logs need'} attention</p><p className="mt-1">Missing: {state.missed.join(', ')}. Select a red day to fill it in.</p></div> : <p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">No overdue sleep logs. Keep your journal going.</p>}
    <div className="flex flex-wrap items-end gap-4"><label className="text-sm"><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} /> Remind me about missed sleep logs</label><label className="text-sm">Daily reminder time<input aria-label="Sleep reminder time" type="time" required value={time} onChange={event => setTime(event.target.value)} className="ml-2 rounded-lg border border-border bg-background p-2" /></label><Button disabled={busy || !time} onClick={() => void save()}>{busy ? 'Saving…' : 'Save reminders'}</Button></div>
    <p className="text-xs text-muted-foreground">Uses your device&apos;s timezone. Reminders appear in the app while it is open or on your next visit; no email or offline push is sent. Today is pending until your reminder time. Days before tracking began are not marked missed.</p>
    <label className="text-sm">Streak type<select aria-label="Sleep streak type" value={metric} onChange={event => setMetric(event.target.value as 'logging' | 'goal')} className="ml-2 rounded-lg border border-border bg-background p-2"><option value="logging">Daily logging</option><option value="goal">Personal duration goal</option></select></label>
    <div className="grid gap-4 sm:grid-cols-2"><div className="rounded-xl bg-primary/10 p-4"><p className="text-xs text-muted-foreground">Current streak</p><p className="text-2xl font-bold text-primary">{state[metric].current} {state[metric].current === 1 ? 'day' : 'days'}</p></div><div className="rounded-xl bg-primary/10 p-4"><p className="text-xs text-muted-foreground">Best streak (loaded history)</p><p className="text-2xl font-bold text-primary">{state[metric].best} {state[metric].best === 1 ? 'day' : 'days'}</p></div></div>
    <p className="text-xs text-muted-foreground">Streaks use consecutive wake-up dates. Today stays open until logged; backfilling a remembered day recalculates streaks. History is limited to your latest 90 entries.</p>
    <SleepCalendar logs={logs} today={state.today} start={state.start} due={state.due} onFill={onFill} />
  </section>
}
