'use client'
import { useEffect, useState } from 'react'
import { useRouter, useParams } from 'next/navigation'
import { useAuthStore } from '@/store/auth'
import { useChatStore } from '@/store/chat'
import { api, Room } from '@/lib/api'
import { ChatView } from '@/components/chat/ChatView'

export default function RoomPage() {
  const { id } = useParams<{ id: string }>()
  const [room, setRoom] = useState<Room | null>(null)
  const [error, setError] = useState('')
  const { token, _hasHydrated } = useAuthStore()
  const { reset, setMembers } = useChatStore()
  const router = useRouter()

  useEffect(() => {
    if (!_hasHydrated) return
    if (!token) { router.replace('/auth'); return }
    reset()
    api.rooms.get(id, token)
      .then(r => {
        setRoom(r)
        setMembers(r.members.map(m => ({
          userId: m.userId,
          displayName: m.user.displayName,
          avatarInitials: m.user.avatarInitials,
          publicKey: m.publicKey,
        })))
      })
      .catch(e => setError(e.message))
  }, [id, token, _hasHydrated, reset, setMembers, router])

  if (error) return (
    <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
      <div className="text-center space-y-3">
        <p className="text-rose-400 text-sm">{error}</p>
        <button onClick={() => router.push('/')} className="text-indigo-400 text-sm hover:underline">← Go home</button>
      </div>
    </div>
  )
  if (!room || !_hasHydrated) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
  return <ChatView room={room} />
}
