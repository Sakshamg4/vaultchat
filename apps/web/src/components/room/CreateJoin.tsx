'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus, ArrowRight, Copy, Share2, Shield, Clock, Users, ChevronDown } from 'lucide-react'
import { api, Room } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/utils'

interface Props { onSuccess?: (room: Room) => void }

export function CreateJoin({ onSuccess }: Props) {
  const [tab, setTab] = useState<'create' | 'join'>('create')
  const [loading, setLoading] = useState(false)
  const [code, setCode] = useState('')
  const [created, setCreated] = useState<Room | null>(null)
  const [maxMembers, setMaxMembers] = useState(2)
  const { token } = useAuthStore()
  const router = useRouter()
  const { toast } = useToast()

  async function createRoom() {
    if (!token) return router.push('/auth')
    setLoading(true)
    try {
      const room = await api.rooms.create({ maxMembers }, token)
      setCreated(room)
      onSuccess?.(room)
    } catch (e: any) { toast(e.message, 'err') }
    finally { setLoading(false) }
  }

  async function joinRoom() {
    if (!token) return router.push('/auth')
    if (code.length < 6 || code.length > 8) { toast('Enter a valid 6-8 character code', 'err'); return }
    setLoading(true)
    try {
      const room = await api.rooms.join(code.toUpperCase(), token)
      toast('Joined! Establishing E2E encryption…', 'ok')
      onSuccess?.(room)
      router.push(`/room/${room.id}`)
    } catch (e: any) { toast(e.message, 'err') }
    finally { setLoading(false) }
  }

  if (created) {
    const link = typeof window !== 'undefined' ? `${window.location.origin}/join/${created.code}` : ''
    return (
      <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-5">
        <div className="text-center mb-5">
          <div className="w-12 h-12 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex items-center justify-center mx-auto mb-3">
            <Shield className="w-6 h-6 text-emerald-400" />
          </div>
          <h2 className="text-base font-bold">Room created!</h2>
          <p className="text-xs text-white/40 mt-1">Share this with your {maxMembers > 2 ? 'team' : 'friend'}</p>
        </div>
        <div className="bg-black/20 border border-white/8 rounded-xl p-5 text-center mb-4">
          <p className="text-[10px] font-mono text-white/30 tracking-widest mb-2">INVITE CODE</p>
          <p className="text-4xl font-bold font-mono tracking-[.2em]">{created.code}</p>
        </div>
        <div className="grid grid-cols-2 gap-2 mb-4">
          <Button variant="secondary" size="sm" onClick={() => { navigator.clipboard.writeText(created.code); toast('Code copied!', 'ok') }} className="text-xs">
            <Copy className="w-3.5 h-3.5" /> Code
          </Button>
          <Button variant="secondary" size="sm" onClick={() => { navigator.clipboard.writeText(link); toast('Link copied!', 'ok') }} className="text-xs">
            <Share2 className="w-3.5 h-3.5" /> Link
          </Button>
        </div>
        <div className="flex items-center justify-center gap-1.5 text-[10px] text-white/25 font-mono mb-4">
          <Clock className="w-3 h-3" /> 24h · <Users className="w-3 h-3" /> max {maxMembers}
        </div>
        <Button className="w-full" onClick={() => router.push(`/room/${created.id}`)}>
          Enter room <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    )
  }

  return (
    <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-5">
      <div className="flex bg-white/5 rounded-xl p-1 mb-5">
        {(['create','join'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={cn('flex-1 py-2 text-sm font-medium rounded-lg transition-all capitalize',
              tab === t ? 'bg-indigo-500 text-white shadow-sm' : 'text-white/40 hover:text-white/60')}>
            {t === 'create' ? '+ New room' : 'Join room'}
          </button>
        ))}
      </div>

      {tab === 'create' ? (
        <div className="space-y-4">
          <div className="bg-black/20 border border-white/5 rounded-xl p-4 space-y-2">
            {[
              ['ECDH-P256 key exchange', 'Browser keys, never leave device'],
              ['AES-256-GCM encryption', 'Every message encrypted client-side'],
              ['Zero-knowledge server', 'Ciphertext only, no plaintext'],
              ['Auto-wipes in 24h', 'Room + all messages deleted'],
            ].map(([t, s]) => (
              <div key={t} className="flex gap-2">
                <span className="text-emerald-400 text-xs mt-0.5">✓</span>
                <div><p className="text-xs font-medium text-white/80">{t}</p><p className="text-[10px] text-white/30">{s}</p></div>
              </div>
            ))}
          </div>
          <div>
            <label className="text-xs text-white/50 mb-2 block flex items-center gap-1.5"><Users className="w-3 h-3" /> Max members</label>
            <div className="grid grid-cols-4 gap-1.5">
              {[2,3,5,10].map(n => (
                <button key={n} onClick={() => setMaxMembers(n)}
                  className={cn('py-2 rounded-lg border text-xs font-mono transition-all',
                    maxMembers === n ? 'bg-indigo-500/10 border-indigo-500/25 text-indigo-300' : 'bg-white/3 border-white/8 text-white/40 hover:text-white/70')}>
                  {n === 2 ? '1+1' : n === 10 ? '10' : n}
                </button>
              ))}
            </div>
          </div>
          <Button className="w-full" loading={loading} onClick={createRoom} size="lg">
            <Plus className="w-4 h-4" /> Create secure room
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-white/50 mb-2">Invite code (6-8 chars)</label>
            <input value={code} onChange={e => setCode(e.target.value.toUpperCase().slice(0, 8))}
              placeholder="A3F9KL22" maxLength={8}
              className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-2xl font-mono font-bold text-center tracking-[.3em] text-white placeholder:text-white/15 outline-none focus:border-indigo-500/50 transition-all" />
          </div>
          <Button className="w-full" loading={loading} onClick={joinRoom} size="lg" disabled={code.length < 6}>
            Join room <ArrowRight className="w-4 h-4" />
          </Button>
          <p className="text-center text-[11px] text-white/25">Or open the invite link your friend sent</p>
        </div>
      )}
    </div>
  )
}
