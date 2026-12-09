'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { formatSleep, localDateTime, recentSleep, sleepCsv, type SleepEntry } from '@/lib/sleep'

export function SleepInsights({ logs }: { logs: SleepEntry[] }) {
  const [goal, setGoal] = useState<number | null>(null)
  const [draft, setDraft] = useState(480)
  const [range, setRange] = useState(7)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setError('')
    fetch('/api/tracking/sleep/goal', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]), cache: 'no-store' })
      .then(async response => {
        const data = await response.json()
        if (!response.ok || typeof data.goalMinutes !== 'number') throw new Error('Could not load your personal goal.')
        if (!controller.signal.aborted) { setGoal(data.goalMinutes); setDraft(data.goalMinutes) }
      }).catch(() => { if (!controller.signal.aborted) setError('Could not load your personal goal. Your sleep journal is still available.') })
    return () => controller.abort()
  }, [retry])
  const today = localDateTime(new Date()).slice(0, 10)
  const entries = recentSleep(logs, today, range)
  const total = entries.reduce((sum, log) => sum + log.durationMinutes, 0)
  const met = goal === null ? null : entries.filter(log => log.durationMinutes >= goal).length
  const save = async () => {
    setSaving(true)
    try {
      const response = await fetch('/api/tracking/sleep/goal', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ goalMinutes: draft }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Could not save goal.')
      setGoal(data.goalMinutes)
      toast.success('Personal sleep goal saved')
    } catch (error) { toast.error(error instanceof Error ? error.message : 'Could not save goal') }
    finally { setSaving(false) }
  }
  const download = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF' + sleepCsv(entries)], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `sleep-journal-${range}-days-${today}.csv`
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return <section aria-label="Personal sleep goal and report" className="space-y-5 rounded-2xl border border-border bg-card p-6">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><h3 className="text-lg font-bold">Your recovery report</h3><p className="mt-1 text-xs text-muted-foreground">Set your own duration target and review your recorded sleep.</p></div><label className="text-sm">Report period<select aria-label="Sleep report period" value={range} onChange={event => setRange(Number(event.target.value))} className="ml-2 rounded-lg border border-border bg-background p-2"><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select></label></div>
    {error ? <div role="alert" className="text-sm text-muted-foreground">{error} <button type="button" onClick={() => setRetry(value => value + 1)} className="text-primary underline">Retry goal</button></div> : <div className="flex flex-wrap items-end gap-3"><label htmlFor="sleep-goal" className="text-sm font-medium">Personal nightly goal<select id="sleep-goal" value={draft} disabled={saving || goal === null} onChange={event => setDraft(Number(event.target.value))} className="mt-2 block rounded-lg border border-border bg-background p-3">{Array.from({ length: 17 }, (_, index) => 240 + index * 30).map(minutes => <option key={minutes} value={minutes}>{formatSleep(minutes)}</option>)}</select></label><Button type="button" onClick={() => void save()} disabled={saving || goal === null || goal === draft}>{saving ? 'Saving goal…' : 'Save goal'}</Button><span className="pb-2 text-xs text-muted-foreground">A personal target, not a medical assessment.</span></div>}
    <dl className="grid gap-4 sm:grid-cols-3">{[
      ['Recorded days', `${entries.length} / ${range}`],
      ['Average duration', entries.length ? formatSleep(total / entries.length) : 'No data'],
      ['Personal goal met', met === null ? 'Goal unavailable' : `${met} of ${entries.length} recorded days`],
    ].map(([label, value]) => <div key={label} className="rounded-xl bg-muted/50 p-4"><dt className="text-xs text-muted-foreground">{label}</dt><dd className="mt-2 text-lg font-bold text-primary">{value}</dd></div>)}</dl>
    <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted-foreground">Only saved records are included. Missing days are excluded from the average.</p><Button type="button" variant="outline" disabled={!entries.length} onClick={download}>Export {range}-day CSV</Button></div>
  </section>
}
