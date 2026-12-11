'use client'
import { useEffect } from 'react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'

export function SleepReminderCheck({ userId }: { userId: string }) {
  const router = useRouter()
  useEffect(() => {
    let stopped = false, busy = false
    const check = async () => {
      if (busy || document.visibilityState !== 'visible') return
      busy = true
      try {
        const response = await fetch('/api/tracking/sleep/reminders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ timezoneOffset: new Date().getTimezoneOffset() }), signal: AbortSignal.timeout(10000) })
        if (!response.ok) return
        const data = await response.json()
        if (!stopped && data.notification) toast.warning(data.notification.title, { id: data.notification._id, description: data.notification.message, action: { label: 'Log sleep', onClick: () => router.push('/sleep') }, duration: 10000 })
      } catch { /* Optional reminders must not block the dashboard. */ }
      finally { busy = false }
    }
    void check()
    const interval = setInterval(() => void check(), 60000)
    document.addEventListener('visibilitychange', check)
    return () => { stopped = true; clearInterval(interval); document.removeEventListener('visibilitychange', check) }
  }, [userId, router])
  return null
}
