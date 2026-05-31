'use client'
import { useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { useAuthStore } from '@/store/auth'
import { api } from '@/lib/api'
import { useToast } from '@/components/ui/Toast'
import { Shield } from 'lucide-react'

export default function JoinPage() {
  const { code } = useParams<{ code: string }>()
  const { token } = useAuthStore()
  const router = useRouter()
  const { toast } = useToast()

  useEffect(() => {
    if (!token) {
      if (typeof window !== 'undefined') sessionStorage.setItem('pendingJoinCode', code)
      router.replace('/auth')
      return
    }
    api.rooms.join(code, token)
      .then(room => { toast('Joined! Establishing encryption…', 'ok'); router.replace(`/room/${room.id}`) })
      .catch(e => { toast(e.message, 'err'); router.replace('/') })
  }, [code, token])

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="text-center space-y-4">
        <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-2xl flex items-center justify-center mx-auto shadow-xl shadow-indigo-500/25 animate-pulse">
          <Shield className="w-7 h-7 text-white" />
        </div>
        <p className="text-white/60 text-sm">Joining secure room…</p>
        <p className="text-white/25 text-xs font-mono tracking-widest">{code}</p>
      </div>
    </div>
  )
}
