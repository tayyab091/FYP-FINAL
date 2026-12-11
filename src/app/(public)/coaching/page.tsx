'use client'
import { PagePhoto } from '@/components/shared/PagePhoto'
import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import { useAuth } from '@/hooks/useAuth'
import { useActivityRefresh } from '@/hooks/useActivityRefresh'
import { usePublicData } from '@/hooks/usePublicData'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Search, Star, MapPin, Building2, ArrowUpRight, ShieldCheck } from 'lucide-react'
import { FadeIn } from '@/components/motion'
import { EmptyState } from '@/components/shared/EmptyState'
import { easeTransition } from '@/lib/motion'
import { Avatar } from '@/components/shared/Avatar'
import { trainerPublicPath } from '@/lib/trainer-slug'
import {
  buildTrainerRelationshipMap,
  connectStatusFromRelationship,
  fetchUserTrainerRelationships,
  type ConnectUiStatus,
  type RelationshipRecordStatus,
} from '@/lib/relationship-ui'

interface Trainer {
  _id: string
  slug?: string
  name?: string
  fullName?: string
  specialty: string | string[]
  country: string
  rating?: number
  bio?: string
  profileImage?: string
  gymName?: string
  distanceKm?: number
  isFallback?: boolean
}

interface TrainersMeta {
  source: 'database' | 'fallback'
  connectable: boolean
}

function parseTrainersResponse(data: unknown): { trainers: Trainer[]; meta?: TrainersMeta } {
  if (Array.isArray(data)) return { trainers: data }
  if (data && typeof data === 'object' && 'trainers' in data) {
    const payload = data as { trainers?: Trainer[]; meta?: TrainersMeta }
    return { trainers: Array.isArray(payload.trainers) ? payload.trainers : [], meta: payload.meta }
  }
  return { trainers: [] }
}

function TrainerCard({
  trainer,
  connectable,
  relationshipStatus,
  onConnect,
}: {
  trainer: Trainer
  connectable: boolean
  relationshipStatus?: RelationshipRecordStatus | null
  onConnect: (id: string) => Promise<void>
}) {
  const initialStatus = connectStatusFromRelationship(relationshipStatus ?? undefined)
  const [status, setStatus] = useState<ConnectUiStatus>(initialStatus)

  useEffect(() => {
    setStatus(connectStatusFromRelationship(relationshipStatus ?? undefined))
  }, [relationshipStatus, trainer._id])

  const name = trainer.name || trainer.fullName || 'Trainer'
  const specialties = Array.isArray(trainer.specialty) ? trainer.specialty : [trainer.specialty].filter(Boolean)



  const handleConnect = async () => {
    if (status !== 'idle') return
    setStatus('loading')
    try {
      await onConnect(trainer._id)
      setStatus('pending')
    } catch (e: unknown) {
      if (e instanceof Error && e.message === 'pending') setStatus('pending')
      else if (e instanceof Error && e.message === 'connected') setStatus('connected')
      else setStatus(initialStatus)
    }
  }

  const isPreview = trainer.isFallback || !connectable
  const disabled = status !== 'idle' || isPreview

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={easeTransition}
      className="card-athletic flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:border-primary/40 hover:shadow-lg"
      role="article"
      aria-label={name}
    >
      <Link href={isPreview ? '/coaching' : trainerPublicPath(trainer)} aria-label={'View ' + name + ' profile'} className="relative flex items-center gap-4 border-b border-border bg-primary/5 px-5 py-6">
        <Avatar
          name={name}
          avatarUrl={trainer.profileImage}
          size="lg"
          className="shrink-0 ring-2 ring-primary/20 ring-offset-4 ring-offset-card"
        />
        <div className="min-w-0"><span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-primary"><ShieldCheck className="size-3.5" />{isPreview ? 'Preview coach' : 'Verified trainer'}</span><h3 className="mt-1 break-words text-lg font-bold text-foreground">{name}</h3><p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="size-3 shrink-0" />{trainer.country || 'Location not listed'}</p></div>
      </Link>

      <div className="p-5 flex flex-col flex-1">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs"><span className="inline-flex items-center gap-1.5 rounded-lg bg-muted px-2 py-1.5"><Star className="size-3.5 fill-amber-400 text-amber-500" /><span className="font-bold">{trainer.rating && trainer.rating > 0 ? trainer.rating.toFixed(1) : 'New'}</span><span className="text-muted-foreground">{trainer.rating && trainer.rating > 0 ? 'rating' : 'trainer'}</span></span>{trainer.distanceKm !== undefined && <span className="text-muted-foreground">{trainer.distanceKm} km straight-line</span>}</div>

        <div className="flex flex-wrap gap-1.5 mb-3">
          {specialties.slice(0, 3).map((s: string) => (
            <span key={s} className="text-[11px] px-2 py-1 rounded-md bg-muted text-foreground border border-border font-medium">
              {s}
            </span>
          ))}
        </div>
        {trainer.gymName && <p className="mb-3 flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-xs text-muted-foreground"><Building2 className="size-4 shrink-0 text-primary" /><span className="truncate">{trainer.gymName}</span></p>}

        {trainer.bio && (
          <p className="text-muted-foreground text-sm line-clamp-3 leading-relaxed mb-4">{trainer.bio}</p>
        )}

        <button
          onClick={handleConnect}
          disabled={disabled}
          className={`mt-auto w-full py-2.5 rounded-xl text-sm font-bold transition-all ${
            status === 'pending' ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200 border border-amber-500/30 cursor-default' :
            status === 'connected' ? 'bg-muted text-muted-foreground border border-border cursor-default' :
            status === 'loading' ? 'bg-primary text-primary-foreground opacity-70 cursor-wait' :
            isPreview ? 'bg-muted text-muted-foreground cursor-not-allowed' :
            'bg-primary text-primary-foreground hover:brightness-95 hover:-translate-y-0.5 active:translate-y-0'
          }`}>
          {status === 'loading' ? 'Sending...' :
           status === 'pending' ? '⏳ Pending' :
           status === 'connected' ? 'Connected' :
           isPreview ? 'Preview profile' :
           'Connect'}
        </button>
        {!isPreview && (
          <Link href={trainerPublicPath(trainer)} className="mt-3 inline-flex items-center justify-center gap-1 text-xs font-semibold text-primary hover:underline">
            View profile <ArrowUpRight className="size-3" />
          </Link>
        )}
      </div>
    </motion.div>
  )
}

function TrainerSkeleton() {
  return (
    <div className="elite-panel overflow-hidden rounded-2xl">
      <div className="h-40 skeleton" />
      <div className="p-5 space-y-3">
        <div className="h-4 skeleton w-3/4" />
        <div className="h-3 skeleton w-1/2" />
        <div className="flex gap-2">
          <div className="h-5 skeleton rounded-full w-20" />
          <div className="h-5 skeleton rounded-full w-16" />
        </div>
        <div className="h-3 skeleton" />
        <div className="h-3 skeleton w-2/3" />
        <div className="h-10 skeleton rounded-xl" />
      </div>
    </div>
  )
}

const SPECIALTIES = ['All', 'Strength Training', 'HIIT', 'Yoga', 'Cardio', 'Bodybuilding', 'CrossFit', 'Pilates', 'Nutrition']
const COUNTRIES = ['All', 'Pakistan', 'UAE', 'UK', 'USA']

export default function CoachingPage() {
  const publicData = usePublicData()
  const { user, isLoading: authLoading } = useAuth()
  const router = useRouter()
  const [trainers, setTrainers] = useState<Trainer[]>([])
  const [meta, setMeta] = useState<TrainersMeta | undefined>()
  const [loading, setLoading] = useState(true)
  const [relationshipMap, setRelationshipMap] = useState<Map<string, RelationshipRecordStatus>>(new Map())
  const [specialty, setSpecialty] = useState('All')
  const [country, setCountry] = useState('All')
  const [search, setSearch] = useState('')
  const [center, setCenter] = useState<{ latitude: number; longitude: number } | null>(null)
  const [radius, setRadius] = useState(10)
  const findNearby = () => {
    if (!navigator.geolocation) { toast.error('Location is unavailable in this browser'); return }
    navigator.geolocation.getCurrentPosition(
      position => setCenter({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
      () => toast.error('Allow location access to find trainers nearby.'),
      { timeout: 8000 },
    )
  }

  const refreshRelationships = useCallback(async () => {
    if (!user || user.role !== 'user') {
      setRelationshipMap(new Map())
      return
    }
    const relationships = await fetchUserTrainerRelationships()
    setRelationshipMap(buildTrainerRelationshipMap(relationships))
  }, [user])

  useEffect(() => {
    if (authLoading) return
    void refreshRelationships()
  }, [authLoading, refreshRelationships])

  useEffect(() => {
    const controller = new AbortController()
    let active = true
    const timeout = setTimeout(() => controller.abort(), 8000)
    setLoading(true)

    const params = new URLSearchParams()
    if (specialty !== 'All') params.set('specialty', specialty)
    if (country !== 'All') params.set('country', country)
    if (search.trim()) params.set('search', search.trim())
    if (center) {
      params.set('lat', String(center.latitude))
      params.set('lng', String(center.longitude))
      params.set('radius', String(radius))
    }

    publicData<unknown>(`/api/trainers${params.size ? '?' + params : ''}`, controller.signal)
      .then(data => {
        if (!active) return
        const parsed = parseTrainersResponse(data)
        setTrainers(parsed.trainers)
        setMeta(parsed.meta)
      })
      .catch(() => { if (active) { setTrainers([]); setMeta(undefined) } })
      .finally(() => { clearTimeout(timeout); if (active) setLoading(false) })

    return () => { active = false; controller.abort(); clearTimeout(timeout) }
  }, [specialty, country, search, publicData, center, radius])

  useActivityRefresh(refreshRelationships, Boolean(user))

  const handleConnect = async (trainerId: string) => {
    if (!user) {
      toast.error('Please sign in to connect with a trainer')
      router.push('/login')
      throw new Error('not logged in')
    }
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    try {
      const res = await fetch(`/api/relationships/request/${trainerId}`, {
        method: 'POST',
        credentials: 'include',
        signal: controller.signal,
      })
      if (res.status === 409) {
        toast('Request already sent')
        throw new Error('pending')
      }
      if (!res.ok) {
        const data = await res.json().catch(() => ({ message: 'Failed to send request' }))
        const message = typeof data.message === 'string' ? data.message : 'Failed to send request'
        toast.error(message)
        if (res.status === 403 && message.toLowerCase().includes('upgrade')) {
          router.push('/subscription')
          throw new Error('upgrade')
        }
        throw new Error('error')
      }
      toast.success('Connection request sent! 🎉')
      await refreshRelationships()
    } finally {
      clearTimeout(timeout)
    }
  }

  return (
    <div className="min-h-screen pt-8 pb-24">
      <FadeIn>
        <div className="page-hero fitness-photo-hero max-w-6xl mx-4 px-6 py-10 sm:mx-6 sm:px-10 md:mx-auto md:py-14 gym-floor min-h-[14rem] md:min-h-[16rem]">
            <PagePhoto kind="coaching" />
          <p className="eyebrow mb-3">Trainer Marketplace</p>
          <h1 className="display-title text-balance text-4xl md:text-6xl text-foreground mb-4">Find Your Perfect Trainer</h1>
          <p className="max-w-xl text-muted-foreground">Discover verified coaches matched to your goals, training style, and location.</p>
          <p className="workout-label mt-3 text-primary/70">Your coach · Your rules · Your gains</p>
        </div>
      </FadeIn>

      <div className="elite-panel max-w-6xl mx-4 mt-6 space-y-4 p-4 sm:mx-6 sm:p-5 md:mx-auto">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" onClick={findNearby} className="btn-accent">Near me</button>
          <label className="flex items-center gap-2 text-sm">Within
            <select aria-label="Trainer distance radius" value={radius} onChange={event => setRadius(Number(event.target.value))} className="select-native">
              {[2, 5, 10, 25, 50, 100].map(value => <option key={value} value={value}>{value} km</option>)}
            </select>
          </label>
          {center && <button type="button" onClick={() => setCenter(null)} className="text-sm text-primary underline">Clear location filter</button>}
          {center && <p className="text-xs text-muted-foreground">Distances use the trainer gym location. Profiles without coordinates are excluded.</p>}
        </div>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by name, specialty, or keyword..."
          className="w-full rounded-xl border border-border bg-muted/60 px-5 py-3.5 text-sm text-foreground outline-none transition-all placeholder:text-muted-foreground focus:border-primary/40 focus:ring-3 focus:ring-primary/10"
        />

        <div className="flex gap-2 flex-wrap">
          {SPECIALTIES.map(s => (
            <button key={s} onClick={() => setSpecialty(s)}
              className={`px-4 py-2 rounded-full text-xs font-semibold border transition-all ${
                specialty === s
                  ? 'bg-primary text-primary-foreground border-primary filter-pill-active'
                  : 'bg-transparent text-muted-foreground border-border hover:border-primary/25'
              }`}>
              {s}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground font-medium">Country:</span>
          <div className="flex gap-2 flex-wrap">
            {COUNTRIES.map(c => (
              <button key={c} onClick={() => setCountry(c)}
                className={`px-3 py-1.5 rounded-full text-xs border transition-all ${
                  country === c
                    ? 'border-sky-400 text-sky-400 bg-sky-400/10'
                    : 'border-border text-muted-foreground hover:border-border'
                }`}>
                {c}
              </button>
            ))}
          </div>
        </div>
      </div>

      {meta?.source === 'fallback' && !loading && (
        <div className="max-w-6xl mx-auto px-6 mt-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200">
            <strong>Preview mode:</strong> Showing sample trainers because the database is empty.
            Run the seed script (see README) to connect with real coaches.
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto px-6 mb-6">
        {!loading && (
          <p className="text-xs text-muted-foreground">
            {trainers.length} trainer{trainers.length !== 1 ? 's' : ''} found
            {specialty !== 'All' && ` in ${specialty}`}
            {country !== 'All' && ` from ${country}`}
          </p>
        )}
      </div>

      <div className="max-w-6xl mx-auto px-6 mt-8">
        {loading ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => <TrainerSkeleton key={i} />)}
          </div>
        ) : trainers.length > 0 ? (
          <AnimatePresence mode="popLayout">
            <motion.div
              key={`${specialty}-${country}-${search}`}
              layout
              className="grid md:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              {trainers.map(t => (
                <TrainerCard
                  key={t._id}
                  trainer={t}
                  connectable={meta?.connectable !== false && !t.isFallback}
                  relationshipStatus={relationshipMap.get(t._id) ?? null}
                  onConnect={handleConnect}
                />
              ))}
            </motion.div>
          </AnimatePresence>
        ) : (
          <EmptyState
            icon={<Search className="size-7" />}
            tagline="No coaches match"
            title="No trainers found"
            description="Try adjusting your filters or search term"
            action={
              <button onClick={() => { setSpecialty('All'); setCountry('All'); setSearch('') }}
                className="btn-accent px-6 text-sm">
                Clear Filters
              </button>
            }
          />
        )}
      </div>
    </div>
  )
}
