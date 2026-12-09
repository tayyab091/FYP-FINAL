'use client'

import dynamic from 'next/dynamic'
import { useAuth } from '@/hooks/useAuth'
import { PageLoader } from '@/components/shared/PageLoader'
import { SignInGate } from '@/components/shared/AccessGate'

const SleepTab = dynamic(() => import('../my-fitness/SleepTab').then(module => module.SleepTab), {
  ssr: false, loading: () => <PageLoader label="Loading Sleep & Recovery" />,
})

export default function SleepPage() {
  const { user, isLoading } = useAuth()
  if (isLoading) return <PageLoader label="Loading Sleep & Recovery" />
  if (!user) return <SignInGate />
  if (user.role !== 'user') return <p className="p-8">Sleep tracking is available in member accounts.</p>
  return <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6"><SleepTab key={user.id} /></main>
}
