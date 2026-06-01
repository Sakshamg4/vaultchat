'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, Shield, LogOut, User, Lock, Clock, EyeOff } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { api } from '@/lib/api'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { cn } from '@/lib/utils'

const TTL_OPTIONS = [
  { label: 'No expiry', value: null },
  { label: '5 minutes', value: 300 },
  { label: '1 hour', value: 3600 },
  { label: '24 hours', value: 86400 },
]

export default function SettingsPage() {
  const { user, token, updateUser, clearAuth, _hasHydrated } = useAuthStore()
  const [defaultTtl, setDefaultTtl] = useState<number | null>(user?.defaultTtl ?? null)
  const [defaultOnetime, setDefaultOnetime] = useState(user?.defaultOnetime ?? false)
  const [saving, setSaving] = useState(false)
  const router = useRouter()
  const { toast } = useToast()

  async function save() {
    if (!token) return
    setSaving(true)
    try {
      const updated = await api.users.updateSettings({ defaultTtl, defaultOnetime }, token)
      updateUser(updated)
      toast('Settings saved', 'ok')
    } catch (e: any) { toast(e.message, 'err') }
    finally { setSaving(false) }
  }

  if (!_hasHydrated || !user) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-32 -right-32 w-80 h-80 bg-violet-600/5 rounded-full blur-[80px]" />
      </div>

      <div className="relative z-10 max-w-lg mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <button onClick={() => router.push('/')} className="w-9 h-9 flex items-center justify-center rounded-xl bg-white/5 border border-white/8 hover:bg-white/8 transition-colors">
            <ChevronLeft className="w-4 h-4 text-white/60" />
          </button>
          <h1 className="text-lg font-bold">Settings</h1>
        </div>

        {/* Profile */}
        <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-5 mb-4">
          <div className="flex items-center gap-4 mb-4 pb-4 border-b border-white/5">
            <Avatar initials={user.avatarInitials} size="lg" />
            <div>
              <p className="font-semibold">{user.displayName}</p>
              <p className="text-sm text-white/40">{user.email}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-mono text-white/30">
            <Lock className="w-3 h-3" />
            Keys generated in browser · Never sent to server
          </div>
        </div>

        {/* Security defaults */}
        <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-5 mb-4">
          <div className="flex items-center gap-2 mb-4">
            <Lock className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-semibold">Security defaults</h2>
          </div>

          <div className="space-y-5">
            <div>
              <label className="text-xs font-medium text-white/60 flex items-center gap-1.5 mb-2">
                <Clock className="w-3 h-3" /> Default message TTL
              </label>
              <div className="grid grid-cols-2 gap-2">
                {TTL_OPTIONS.map(opt => (
                  <button key={String(opt.value)} onClick={() => setDefaultTtl(opt.value)}
                    className={cn('py-2 px-3 rounded-xl border text-xs font-mono transition-all text-left',
                      defaultTtl === opt.value
                        ? 'bg-amber-500/10 border-amber-500/25 text-amber-300'
                        : 'bg-white/3 border-white/8 text-white/40 hover:text-white/70')}>
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium flex items-center gap-1.5"><EyeOff className="w-3.5 h-3.5 text-rose-400" /> One-time view by default</p>
                <p className="text-xs text-white/30 mt-0.5">Secrets auto-destroy after first reveal</p>
              </div>
              <button onClick={() => setDefaultOnetime(v => !v)}
                className={cn('w-11 h-6 rounded-full border transition-all relative flex-shrink-0', defaultOnetime ? 'bg-rose-500/30 border-rose-500/40' : 'bg-white/5 border-white/15')}>
                <span className={cn('absolute top-0.5 w-5 h-5 rounded-full transition-all', defaultOnetime ? 'left-5 bg-rose-400' : 'left-0.5 bg-white/30')} />
              </button>
            </div>
          </div>

          <Button onClick={save} loading={saving} className="w-full mt-5" size="md">
            Save settings
          </Button>
        </div>

        {/* Danger */}
        <div className="bg-rose-500/[0.04] border border-rose-500/15 rounded-2xl p-5">
          <h2 className="text-sm font-semibold text-rose-300 mb-3 flex items-center gap-2">
            <Shield className="w-4 h-4" /> Account
          </h2>
          <Button variant="danger" className="w-full" onClick={() => { clearAuth(); router.push('/auth') }}>
            <LogOut className="w-4 h-4" /> Sign out
          </Button>
        </div>
      </div>
    </div>
  )
}
