'use client'

import { useEffect, useRef, useState } from 'react'
import { Moon, Sunrise, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatSleep, localDateTime, type SleepEntry } from '@/lib/sleep'
import { SleepInsights } from './SleepInsights'
import { SleepConsistency } from './SleepConsistency'

function initialForm() {
  const wake = new Date()
  wake.setHours(7, 0, 0, 0)
  if (wake > new Date()) wake.setDate(wake.getDate() - 1)
  return { bedtime: localDateTime(new Date(wake.getTime() - 8 * 3600000)), wakeTime: localDateTime(wake), quality: 'good' as SleepEntry['quality'], notes: '' }
}

export function SleepTab() {
  const [logs, setLogs] = useState<SleepEntry[]>([])
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [editingDay, setEditingDay] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const formRef = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setError('')
    fetch('/api/tracking/sleep', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]), cache: 'no-store' }).then(async response => {
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Could not load sleep history.')
      if (!controller.signal.aborted) setLogs(data.logs)
    }).catch(error => { if (!controller.signal.aborted) setError(error.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [retry])
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date()
    day.setDate(day.getDate() - 6 + index)
    const key = localDateTime(day).slice(0, 10)
    return { key, label: day.toLocaleDateString(undefined, { weekday: 'short' }), log: logs.find(log => log.day === key) }
  })
  const recorded = days.flatMap(day => day.log ? [day.log] : [])
  const average = recorded.length ? recorded.reduce((sum, log) => sum + log.durationMinutes, 0) / recorded.length : null
  const duration = (new Date(form.wakeTime).getTime() - new Date(form.bedtime).getTime()) / 60000
  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return
    if (!Number.isFinite(duration) || duration < 1 || duration > 1440) { toast.error('Enter a wake time after bedtime, within 24 hours.'); return }
    const wake = new Date(form.wakeTime)
    if (wake.getTime() > Date.now()) { toast.error('Log sleep after you wake up.'); return }
    setBusy(true)
    try {
      const response = await fetch('/api/tracking/sleep', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, ...(editingDay ? { id: logs.find(log => log.day === editingDay)?._id } : {}), bedtime: new Date(form.bedtime).toISOString(), wakeTime: wake.toISOString(), timezoneOffset: wake.getTimezoneOffset() }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message)
      setLogs(current => [data.log, ...current.filter(log => log._id !== data.log._id && log.day !== data.log.day)].sort((a, b) => b.day.localeCompare(a.day)))
      setEditingDay(null)
      setForm(initialForm())
      toast.success('Sleep log saved')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not save sleep log') }
    finally { setBusy(false) }
  }
  const remove = async (log: SleepEntry) => {
    if (!window.confirm('Delete this sleep log?')) return
    setBusy(true)
    try {
      const response = await fetch('/api/tracking/sleep?id=' + encodeURIComponent(log._id), { method: 'DELETE' })
      if (!response.ok) throw new Error('Could not delete sleep log')
      setLogs(current => current.filter(entry => entry._id !== log._id))
      if (editingDay === log.day) { setEditingDay(null); setForm(initialForm()) }
      toast.success('Sleep log deleted')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not delete sleep log') }
    finally { setBusy(false) }
  }
  if (loading) return <p role="status" className="p-8 text-muted-foreground">Loading sleep history…</p>
  if (error) return <div role="alert" className="rounded-2xl border border-border p-6"><p>{error}</p><Button onClick={() => setRetry(value => value + 1)} className="mt-3">Retry</Button></div>
  return <div className="space-y-6">
    <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6"><p className="text-xs font-bold uppercase tracking-widest text-primary">Recovery journal</p><h2 className="mt-2 flex items-center gap-2 text-2xl font-bold"><Moon className="size-6 text-primary" /> Sleep & Recovery</h2><p className="mt-2 text-sm text-muted-foreground">Record your main sleep each day and see how your rest changes. Times use your device&apos;s timezone; entries belong to the day you wake up.</p></div>
    <div className="grid gap-4 sm:grid-cols-3">{[
      [logs[0] ? 'Latest sleep · ' + logs[0].day : 'Latest sleep', logs[0] ? formatSleep(logs[0].durationMinutes) : 'No logs yet'],
      ['7-day average', average !== null ? formatSleep(average) : 'No data'],
      ['Days recorded (last 7 days)', recorded.length + ' / 7'],
    ].map(([label, value]) => <div key={label} className="rounded-2xl border border-border bg-card p-5"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold text-primary">{value}</p></div>)}</div>
    <SleepInsights logs={logs} />
    <SleepConsistency logs={logs} onFill={day => {
      const log = logs.find(entry => entry.day === day)
      if (log) { setEditingDay(log.day); setForm({ bedtime: localDateTime(new Date(log.bedtime)), wakeTime: localDateTime(new Date(log.wakeTime)), quality: log.quality, notes: log.notes }) }
      else { const wake = new Date(day + 'T07:00:00'); setEditingDay(null); setForm({ bedtime: localDateTime(new Date(wake.getTime() - 8 * 3600000)), wakeTime: localDateTime(wake), quality: 'good', notes: '' }) }
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }} />
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <form ref={formRef} onSubmit={save} className="scroll-mt-24 space-y-4 rounded-2xl border border-border bg-card p-6">
        <h3 className="flex items-center gap-2 text-lg font-bold"><Sunrise className="size-5 text-primary" />{editingDay ? 'Edit sleep log' : 'Log your sleep'}</h3>
        <label className="block text-sm font-medium" htmlFor="sleep-bedtime">Bedtime<Input id="sleep-bedtime" type="datetime-local" required value={form.bedtime} disabled={busy} onChange={event => setForm({ ...form, bedtime: event.target.value })} className="mt-2" /></label>
        <label className="block text-sm font-medium" htmlFor="sleep-wake">Wake time<Input id="sleep-wake" type="datetime-local" required value={form.wakeTime} disabled={busy} onChange={event => setForm({ ...form, wakeTime: event.target.value })} className="mt-2" /></label>
        <p aria-live="polite" className="text-sm text-primary">Duration: {Number.isFinite(duration) && duration > 0 && duration <= 1440 ? formatSleep(duration) : 'Check your times'}</p>
        <label htmlFor="sleep-quality" className="block text-sm font-medium">How did you sleep?<select id="sleep-quality" value={form.quality} disabled={busy} onChange={event => setForm({ ...form, quality: event.target.value as SleepEntry['quality'] })} className="mt-2 block w-full rounded-lg border border-border bg-background p-3">{['restless', 'fair', 'good', 'great'].map(quality => <option key={quality} value={quality}>{quality.charAt(0).toUpperCase() + quality.slice(1)}</option>)}</select></label>
        <label htmlFor="sleep-notes" className="block text-sm font-medium">Notes (optional)<textarea id="sleep-notes" maxLength={500} value={form.notes} disabled={busy} onChange={event => setForm({ ...form, notes: event.target.value })} placeholder="For example: woke up twice" className="mt-2 block min-h-20 w-full rounded-lg border border-border bg-background p-3" /></label>
        <p className="text-xs text-muted-foreground">One main sleep log per wake-up day. Saving that day again updates its entry. Your journal is private to your account.</p>
        <div className="flex gap-3"><Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save sleep log'}</Button>{editingDay && <Button type="button" variant="outline" disabled={busy} onClick={() => { setEditingDay(null); setForm(initialForm()) }}>Cancel edit</Button>}</div>
      </form>
      <section className="rounded-2xl border border-border bg-card p-6" aria-label="Sleep duration over the last seven days">
        <h3 className="text-lg font-bold">Your last seven days</h3><p className="mt-1 text-xs text-muted-foreground">Average includes recorded days only. Missing days are not counted as zero sleep.</p>
        <div className="mt-6 flex h-52 items-end gap-2">{days.map(day => <div key={day.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2"><span className="text-[10px] text-muted-foreground">{day.log ? formatSleep(day.log.durationMinutes) : '—'}</span><div role="img" aria-label={day.key + ': ' + (day.log ? formatSleep(day.log.durationMinutes) : 'Not recorded')} className={'w-full max-w-12 rounded-t-md ' + (day.log ? 'bg-primary' : 'border border-dashed border-border')} style={{ height: day.log ? Math.max(4, day.log.durationMinutes / 1440 * 150) : 4 }} /><span className="text-xs text-muted-foreground">{day.label}</span></div>)}</div>
      </section>
    </div>
    <section className="rounded-2xl border border-border bg-card p-6"><h3 className="text-lg font-bold">Sleep history</h3>{!logs.length ? <p className="py-8 text-sm text-muted-foreground">No sleep logged yet. Save your first night to start your recovery journal.</p> : <div className="mt-4 overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border text-muted-foreground"><th className="p-3">Wake-up day</th><th className="p-3">Duration</th><th className="p-3">Quality / notes</th><th className="p-3">Actions</th></tr></thead><tbody>{logs.map(log => <tr key={log._id} className="border-b border-border last:border-0"><td className="whitespace-nowrap p-3">{log.day}</td><td className="whitespace-nowrap p-3 font-semibold">{formatSleep(log.durationMinutes)}</td><td className="max-w-xs p-3"><span className="capitalize">{log.quality}</span>{log.notes && <p className="mt-1 break-words text-xs text-muted-foreground">{log.notes}</p>}</td><td className="p-3"><div className="flex gap-2"><Button type="button" size="sm" variant="outline" aria-label={'Edit sleep log ' + log.day} disabled={busy} onClick={() => { setEditingDay(log.day); setForm({ bedtime: localDateTime(new Date(log.bedtime)), wakeTime: localDateTime(new Date(log.wakeTime)), quality: log.quality, notes: log.notes }); formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}><Pencil className="size-4" /></Button><Button type="button" size="sm" variant="outline" aria-label={'Delete sleep log ' + log.day} disabled={busy} onClick={() => void remove(log)}><Trash2 className="size-4" /></Button></div></td></tr>)}</tbody></table></div>}</section>
  </div>
}
