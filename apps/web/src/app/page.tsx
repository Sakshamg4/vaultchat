'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Shield, LogOut, Plus, Copy, Share2, Trash2, Clock, Users, ChevronRight } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { api, Room } from '@/lib/api'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { RoomSkeleton } from '@/components/ui/Skeleton'
import { CreateJoin } from '@/components/room/CreateJoin'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/utils'

function fmtExpiry(d: string) {
  const diff = new Date(d).getTime() - Date.now()
  if (diff < 0) return 'Expired'
  const h = Math.floor(diff / 3600000)
  if (h < 1) return `${Math.floor(diff / 60000)}m left`
  if (h < 24) return `${h}h left`
  return `${Math.floor(h / 24)}d left`
}

const STATUS_STYLE: Record<string, string> = {
  ACTIVE:  'bg-emerald-500/10 text-emerald-300 border-emerald-500/20',
  PENDING: 'bg-amber-500/10 text-amber-300 border-amber-500/15',
  EXPIRED: 'bg-white/5 text-white/30 border-white/10',
}

export default function Home() {
  const [rooms, setRooms] = useState<Room[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [destroying, setDestroying] = useState<string | null>(null)
  const { token, user, clearAuth, _hasHydrated } = useAuthStore()
  const router = useRouter()
  const { toast } = useToast()

  useEffect(() => { 
    if (_hasHydrated && !token) router.replace('/auth') 
  }, [_hasHydrated, token, router])

  useEffect(() => {
    if (!token || !_hasHydrated) return
    api.rooms.list(token).then(r => { setRooms(r); setLoading(false) }).catch(() => setLoading(false))
  }, [token, _hasHydrated])

  async function destroyRoom(id: string) {
    if (!token) return
    setDestroying(id)
    try {
      await api.rooms.destroy(id, token)
      setRooms(r => r.map(x => x.id === id ? { ...x, status: 'EXPIRED', destroyedAt: new Date().toISOString() } : x))
      toast('Room destroyed · Messages wiped', 'ok')
    } catch (e: any) { toast(e.message, 'err') }
    finally { setDestroying(null) }
  }

  function copyCode(code: string) {
    navigator.clipboard.writeText(`${window.location.origin}/join/${code}`).catch(() => {})
    toast('Invite link copied!', 'ok')
  }

  if (!_hasHydrated || (!token || !user)) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  const activeRooms = rooms.filter(r => r.status !== 'EXPIRED')
  const expiredRooms = rooms.filter(r => r.status === 'EXPIRED')

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-indigo-600/6 rounded-full blur-[100px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.012)_1px,transparent_0)] bg-[size:32px_32px]" />
      </div>

      <header className="relative z-10 flex items-center gap-3 px-5 py-4 border-b border-white/5 bg-slate-950/80 backdrop-blur-xl">
        <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/25 flex-shrink-0">
          <Shield className="w-4 h-4 text-white" strokeWidth={2.5} />
        </div>
        <span className="text-base font-bold tracking-tight bg-gradient-to-r from-indigo-300 to-violet-300 bg-clip-text text-transparent">VaultChat</span>
        <div className="ml-auto flex items-center gap-3">
          <Avatar initials={user.avatarInitials} size="sm" />
          <div className="hidden sm:block">
            <p className="text-xs font-semibold text-white/80">{user.displayName}</p>
            <p className="text-[10px] text-white/30">{user.email}</p>
          </div>
          <button onClick={() => router.push('/settings')}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/8 hover:bg-white/8 transition-colors text-xs text-white/50 hover:text-white/70">
            Settings
          </button>
          <button onClick={() => { clearAuth(); router.push('/auth') }}
            className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/5 border border-white/8 hover:bg-white/8 transition-colors">
            <LogOut className="w-3.5 h-3.5 text-white/40" />
          </button>
        </div>
      </header>

      <main className="flex-1 relative z-10 max-w-2xl mx-auto w-full px-4 py-6 pb-24">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="text-lg font-bold">Secure rooms</h1>
            <p className="text-xs text-white/40 mt-0.5">E2E encrypted · zero knowledge</p>
          </div>
          <Button onClick={() => setShowCreate(v => !v)} size="sm">
            <Plus className="w-4 h-4" />
            {showCreate ? 'Close' : 'New room'}
          </Button>
        </div>

        {showCreate && (
          <div className="mb-6">
            <CreateJoin onSuccess={(room) => {
              setRooms(r => [room, ...r.filter(x => x.id !== room.id)])
              setShowCreate(false)
            }} />
          </div>
        )}

        {loading ? <RoomSkeleton /> : (
          <div className="space-y-2">
            {rooms.length === 0 && (
              <div className="text-center py-16 space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-white/5 border border-white/8 flex items-center justify-center mx-auto">
                  <Shield className="w-7 h-7 text-white/20" />
                </div>
                <p className="text-sm text-white/40">No rooms yet</p>
                <p className="text-xs text-white/25">Create one to start sharing secrets securely</p>
              </div>
            )}

            {activeRooms.map(room => {
              const peers = room.members.filter(m => m.userId !== user.id)
              const peerName = peers.length === 1 ? peers[0]?.user?.displayName : `${room.members.length} members`
              const peerInitials = peers.length === 1 ? peers[0]?.user?.avatarInitials : '##'
              return (
                <div key={room.id} className="group bg-white/[0.03] border border-white/7 hover:border-white/12 rounded-2xl p-4 transition-all">
                  <div className="flex items-center gap-3">
                    {peers.length === 1
                      ? <Avatar initials={peerInitials} size="md" />
                      : <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center flex-shrink-0"><Users className="w-5 h-5 text-indigo-300" /></div>
                    }
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-0.5">
                        <p className="text-sm font-semibold truncate">{room.name || peerName || 'Waiting for member…'}</p>
                        <span className={cn('text-[9px] font-mono px-1.5 py-0.5 rounded-md border flex-shrink-0', STATUS_STYLE[room.status])}>
                          {room.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] font-mono text-white/30">
                        <span className="tracking-widest font-bold text-white/50">{room.code}</span>
                        <span>·</span>
                        <Clock className="w-2.5 h-2.5" />
                        <span>{fmtExpiry(room.expiresAt)}</span>
                        <span>·</span>
                        <Users className="w-2.5 h-2.5" />
                        <span>{room.members.length}/{room.maxMembers}</span>
                      </div>
                    </div>
                    <button onClick={() => router.push(`/room/${room.id}`)}
                      className="w-9 h-9 flex items-center justify-center rounded-xl bg-indigo-500/10 border border-indigo-500/20 hover:bg-indigo-500/20 transition-colors flex-shrink-0">
                      <ChevronRight className="w-4 h-4 text-indigo-300" />
                    </button>
                  </div>

                  <div className="flex gap-2 mt-3 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => copyCode(room.code)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/8 text-[10.5px] text-white/40 hover:text-white/70 transition-colors">
                      <Copy className="w-3 h-3" /> Copy link
                    </button>
                    {room.createdById === user.id && (
                      <button onClick={() => destroyRoom(room.id)} disabled={destroying === room.id}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/5 border border-rose-500/15 text-[10.5px] text-rose-400/60 hover:text-rose-300 hover:bg-rose-500/10 transition-colors disabled:opacity-50">
                        <Trash2 className="w-3 h-3" />
                        {destroying === room.id ? 'Destroying…' : 'Destroy'}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}

            {expiredRooms.length > 0 && (
              <div className="mt-4">
                <p className="text-[9px] font-mono text-white/20 uppercase tracking-widest mb-2 px-1">Expired rooms</p>
                {expiredRooms.slice(0, 3).map(room => (
                  <div key={room.id} className="flex items-center gap-3 p-3 rounded-xl opacity-40 mb-1">
                    <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center flex-shrink-0">
                      <Shield className="w-4 h-4 text-white/20" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-white/40 truncate">{room.name || room.code}</p>
                      <p className="text-[10px] font-mono text-white/20">{room.destroyedAt ? 'Destroyed' : 'Expired'}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Mobile bottom bar */}
      <div className="fixed bottom-0 left-0 right-0 z-50 lg:hidden bg-slate-950/95 backdrop-blur-xl border-t border-white/5">
        <div className="flex items-center relative" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
          <button onClick={() => router.push('/')} className="flex-1 flex flex-col items-center gap-1 py-3 text-indigo-400">
            <Shield className="w-5 h-5" />
            <span className="text-[10px] font-medium">Rooms</span>
          </button>
          <button onClick={() => setShowCreate(true)}
            className="absolute left-1/2 -translate-x-1/2 -top-5 w-12 h-12 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-full flex items-center justify-center shadow-lg shadow-indigo-500/40 hover:scale-105 active:scale-95 transition-transform">
            <Plus className="w-5 h-5 text-white" strokeWidth={2.5} />
          </button>
          <button onClick={() => router.push('/settings')} className="flex-1 flex flex-col items-center gap-1 py-3 text-white/30">
            <LogOut className="w-5 h-5" />
            <span className="text-[10px] font-medium">Settings</span>
          </button>
        </div>
      </div>
    </div>
  )
}
