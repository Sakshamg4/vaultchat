'use client'
import { useEffect, useRef, useState, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { Send, Lock, EyeOff, ChevronLeft, ShieldCheck, FileCode, Paperclip, Loader2, Users } from 'lucide-react'
import { useAuthStore } from '@/store/auth'
import { useChatStore } from '@/store/chat'
import { useSocket } from '@/hooks/useSocket'
import { api, Room } from '@/lib/api'
import { decrypt, isLikelySecret } from '@/lib/crypto'
import { Avatar } from '@/components/ui/Avatar'
import { SecretCard } from './SecretCard'
import { EnvParser } from './EnvParser'
import { TtlPicker } from './TtlPicker'
import { KeyFingerprint } from './KeyFingerprint'
import { useToast } from '@/components/ui/Toast'
import { cn, fmtTime } from '@/lib/utils'

interface Props { room: Room }

export function ChatView({ room }: Props) {
  const [text, setText] = useState('')
  const [secretMode, setSecretMode] = useState(false)
  const [onetimeMode, setOnetimeMode] = useState(false)
  const [ttl, setTtl] = useState(0)
  const [showEnv, setShowEnv] = useState(false)
  const [showCrypto, setShowCrypto] = useState(false)
  const [showMembers, setShowMembers] = useState(false)
  const [sending, setSending] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const msgsRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const typingTimer = useRef<ReturnType<typeof setTimeout>|null>(null)
  const router = useRouter()
  const { toast } = useToast()
  const { token, user } = useAuthStore()
  const { messages, sessionKeys, peerOnline, peerTyping, members, setMessages, updateMessage, reset } = useChatStore()
  const { sendMessage, emitTyping, markViewed, fingerprint, mitmWarning, dismissMitmWarning } = useSocket(room.id)

  const peers = room.members.filter(m => m.userId !== user?.id)
  const firstPeer = peers[0]
  const anyKeyReady = Array.from(sessionKeys.keys()).some(id => id !== user?.id)

  useEffect(() => {
    if (!token || !anyKeyReady || historyLoaded) return
    api.rooms.messages(room.id, token).then(async msgs => {
      const decrypted = await Promise.all(msgs.map(async m => {
        const senderKey = sessionKeys.get(m.senderId)
        if (!senderKey) return { ...m }
        try { 
          if (m.iv === 'multi') {
            const payload = JSON.parse(m.ciphertext)
            const entry = payload[user?.id || '']
            if (entry) return { ...m, plaintext: await decrypt(senderKey, entry.ct, entry.iv) }
          } else {
            return { ...m, plaintext: await decrypt(senderKey, m.ciphertext, m.iv) }
          }
          return { ...m }
        }
        catch { return { ...m, plaintext: '[Decrypt error]' } }
      }))
      setMessages(decrypted)
      setHistoryLoaded(true)
    }).catch(() => {})
  }, [token, anyKeyReady, historyLoaded, sessionKeys, user?.id, room.id, setMessages])

  useEffect(() => {
    msgsRef.current?.scrollTo({ top: msgsRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  const getTargetPeerId = () => {
    const ids = Array.from(sessionKeys.keys()).filter(id => id !== user?.id)
    return ids[0] || ''
  }

  async function send() {
    const t = text.trim()
    if (!t || !anyKeyReady || sending) return
    const peerId = getTargetPeerId()
    if (!peerId) return
    setSending(true)
    const isSecret = secretMode || isLikelySecret(t)
    try {
      await sendMessage(t, isSecret ? 'SECRET' : 'TEXT', peerId, { onetime: onetimeMode, ttlSeconds: ttl || undefined })
      setText('')
      if (taRef.current) taRef.current.style.height = 'auto'
    } catch (e: any) { toast(e.message, 'err') }
    finally { setSending(false) }
  }

  async function sendEnv(raw: string) {
    const peerId = getTargetPeerId()
    if (!peerId) throw new Error('No peer connected')
    await sendMessage(raw, 'ENV', peerId, { ttlSeconds: ttl || undefined })
  }

  async function handleReveal(id: string) {
    const msg = messages.find(m => m.id === id)
    if (!msg) return
    const sk = sessionKeys.get(msg.senderId)
    if (!sk) return
    const plaintext = await decrypt(sk, msg.ciphertext, msg.iv)
    updateMessage(id, { plaintext })
  }

  function handleTyping(val: string) {
    setText(val)
    emitTyping(true)
    if (typingTimer.current) clearTimeout(typingTimer.current)
    typingTimer.current = setTimeout(() => emitTyping(false), 1500)
  }

  const onlinePeers = peers.filter(p => peerOnline.has(p.userId))
  const peerLabel = peers.length === 1
    ? (members.find(m => m.userId === firstPeer?.userId)?.displayName || firstPeer?.user?.displayName || 'Waiting…')
    : `${peers.length} members`

  return (
    <div className="flex flex-col h-full bg-slate-950 text-white relative">
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-indigo-600/5 rounded-full blur-[100px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.012)_1px,transparent_0)] bg-[size:32px_32px]" />
      </div>

      {/* Header */}
      <div className="relative z-10 flex items-center gap-3 px-4 py-3 border-b border-white/5 bg-slate-950/90 backdrop-blur-xl">
        <button onClick={() => router.push('/')} className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/5 border border-white/8 hover:bg-white/8 transition-colors flex-shrink-0">
          <ChevronLeft className="w-4 h-4 text-white/60" />
        </button>

        {peers.length === 1 ? (
          <Avatar initials={firstPeer?.user?.avatarInitials || '??'} online={peerOnline.has(firstPeer?.userId)} />
        ) : (
          <div className="relative w-10 h-10 flex-shrink-0">
            {peers.slice(0,3).map((p, i) => (
              <div key={p.userId} className="absolute w-6 h-6 rounded-lg border border-slate-950" style={{ left: i*8, top: i*4, zIndex: 3-i }}>
                <Avatar initials={p.user?.avatarInitials || '??'} size="xs" />
              </div>
            ))}
          </div>
        )}

        <div className="flex-1 min-w-0">
          <p className="text-sm font-bold truncate">{peerLabel}</p>
          <p className="text-[10px] font-mono truncate">
            {peerTyping ? <span className="text-indigo-300 animate-pulse">{peerTyping} typing…</span>
              : anyKeyReady ? <span className="text-emerald-400">🔒 E2E active · {onlinePeers.length}/{peers.length} online</span>
              : <span className="text-white/30">⌛ Waiting for connection…</span>}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="hidden sm:flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-emerald-500/5 border border-emerald-500/12">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
            <span className="text-[9.5px] font-mono text-emerald-300">E2E</span>
          </div>
          {peers.length > 1 && (
            <button onClick={() => setShowMembers(v => !v)} className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/5 border border-white/8 hover:bg-white/8 transition-colors">
              <Users className="w-3.5 h-3.5 text-white/50" />
            </button>
          )}
          <button onClick={() => setShowCrypto(v => !v)} className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/5 border border-white/8 hover:bg-white/8 transition-colors">
            <ShieldCheck className="w-3.5 h-3.5 text-white/50" />
          </button>
        </div>
      </div>

      {/* Members panel */}
      {showMembers && (
        <div className="relative z-10 mx-4 mt-3 p-3 bg-white/[0.03] border border-white/8 rounded-xl">
          <p className="text-[9px] font-mono text-white/30 uppercase tracking-widest mb-2">Room members</p>
          <div className="space-y-2">
            {room.members.map(m => (
              <div key={m.userId} className="flex items-center gap-2">
                <Avatar initials={m.user?.avatarInitials || '??'} size="xs" online={peerOnline.has(m.userId) || m.userId === user?.id} />
                <span className="text-xs text-white/70">{m.user?.displayName}{m.userId === user?.id ? ' (you)' : ''}</span>
                <span className="ml-auto text-[9px] font-mono text-white/25">{m.role}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Crypto info */}
      {showCrypto && (
        <div className="relative z-10 mx-4 mt-3 p-3 bg-indigo-500/5 border border-indigo-500/12 rounded-xl text-[10px] font-mono text-white/40 space-y-1">
          <p className="text-indigo-300 font-semibold">// SESSION INFO</p>
          <p>Room code: <span className="text-white/60 tracking-widest">{room.code}</span></p>
          <p>Keys ready: <span className={sessionKeys.size > 0 ? 'text-emerald-300' : 'text-amber-300'}>{sessionKeys.size} peer{sessionKeys.size !== 1 ? 's' : ''}</span></p>
          <p>Algorithm: <span className="text-white/60">ECDH-P256 + AES-256-GCM</span></p>
        </div>
      )}

      <KeyFingerprint
        fingerprint={fingerprint}
        peerName={members.find(m => m.userId !== user?.id)?.displayName || peers[0]?.user?.displayName || 'peer'}
        mitmWarning={mitmWarning}
        onDismissWarning={dismissMitmWarning}
      />

      {/* Invite banner when no peers */}
      {!anyKeyReady && (
        <div className="relative z-10 mx-4 mt-3 p-4 bg-white/[0.02] border border-dashed border-white/10 rounded-xl text-center">
          <p className="text-xs text-white/40 mb-2">Share this code with your friend</p>
          <p className="text-3xl font-bold font-mono tracking-[.3em] text-white">{room.code}</p>
          <button onClick={() => { navigator.clipboard.writeText(`${window.location.origin}/join/${room.code}`); toast('Link copied!', 'ok') }}
            className="mt-3 text-[11px] text-indigo-400 hover:text-indigo-300 transition-colors">
            Copy invite link →
          </button>
        </div>
      )}

      {/* Messages */}
      <div ref={msgsRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 relative z-10">
        {messages.map(msg => {
          const isMe = msg.senderId === user?.id
          if (msg.type === 'SECRET' || msg.type === 'ENV') {
            return (
              <div key={msg.id} className={cn('flex flex-col gap-1', isMe ? 'items-end' : 'items-start')}>
                <SecretCard msg={msg} isMe={isMe} onReveal={handleReveal} onMarkViewed={markViewed} />
              </div>
            )
          }
          return (
            <div key={msg.id} className={cn('flex gap-2 items-end', isMe && 'flex-row-reverse')}>
              <Avatar initials={msg.sender.avatarInitials} size="xs" className="mb-0.5 flex-shrink-0" />
              <div className={cn('max-w-[75%] flex flex-col gap-0.5', isMe && 'items-end')}>
                {!isMe && messages.filter(m => m.senderId !== user?.id).length > 0 && room.members.length > 2 && (
                  <span className="text-[10px] font-mono text-white/30 ml-1">{msg.sender.displayName}</span>
                )}
                <div className={cn('px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed',
                  isMe ? 'bg-indigo-500/20 border border-indigo-500/25 rounded-br-sm' : 'bg-white/[0.06] border border-white/8 rounded-bl-sm text-white/90')}>
                  {msg.plaintext || <span className="text-white/25 italic text-xs">Decrypting…</span>}
                </div>
                <span className="text-[9px] font-mono text-white/20 flex items-center gap-1">
                  {fmtTime(msg.createdAt)}
                  {isMe && <span className="text-emerald-400/60">✓ enc</span>}
                </span>
              </div>
            </div>
          )
        })}
        {peerTyping && (
          <div className="flex gap-2 items-end">
            <Avatar initials={members.find(m => m.displayName === peerTyping)?.avatarInitials || '??'} size="xs" />
            <div className="bg-white/5 border border-white/8 rounded-2xl rounded-bl-sm px-3.5 py-2.5 flex items-center gap-1">
              {[0,1,2].map(i => <span key={i} className="w-1.5 h-1.5 bg-white/30 rounded-full animate-bounce" style={{ animationDelay: `${i*150}ms` }} />)}
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="relative z-10 p-3 border-t border-white/5 bg-slate-950/95 backdrop-blur-xl pb-safe">
        <div className="flex items-center gap-1.5 mb-2 flex-wrap">
          <button onClick={() => setSecretMode(v => !v)}
            className={cn('flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-mono transition-all',
              secretMode ? 'bg-indigo-500/10 border-indigo-500/25 text-indigo-300' : 'bg-white/3 border-white/8 text-white/35 hover:text-white/60')}>
            <Lock className="w-2.5 h-2.5" /> Secret
          </button>
          <button onClick={() => setOnetimeMode(v => !v)}
            className={cn('flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-mono transition-all',
              onetimeMode ? 'bg-rose-500/10 border-rose-500/25 text-rose-300' : 'bg-white/3 border-white/8 text-white/35 hover:text-white/60')}>
            <EyeOff className="w-2.5 h-2.5" /> 1×
          </button>
          <button onClick={() => setShowEnv(true)}
            className="flex items-center gap-1 px-2 py-1 rounded-lg border text-[10.5px] font-mono transition-all bg-white/3 border-white/8 text-white/35 hover:text-emerald-400 hover:border-emerald-500/25">
            <FileCode className="w-2.5 h-2.5" /> .env
          </button>
          <div className="flex-1" />
          <TtlPicker value={ttl} onChange={setTtl} />
        </div>

        <div className="flex gap-2 items-end">
          <div className={cn('flex-1 rounded-2xl border px-3 pt-2.5 pb-2 transition-all',
            secretMode ? 'bg-indigo-950/40 border-indigo-500/30 focus-within:border-indigo-500/50' : 'bg-white/5 border-white/8 focus-within:border-indigo-500/30')}>
            {secretMode && <p className="text-[8.5px] font-mono text-indigo-400 tracking-wide mb-1">// ENCRYPTING WITH PEER PUBLIC KEY</p>}
            <textarea
              ref={taRef}
              value={text}
              onChange={e => { handleTyping(e.target.value); e.target.style.height='auto'; e.target.style.height=Math.min(e.target.scrollHeight,100)+'px' }}
              onKeyDown={e => { if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send()} }}
              placeholder={anyKeyReady ? (secretMode ? 'Paste secret or API key…' : 'Type a message… (Enter to send)') : 'Waiting for peer…'}
              disabled={!anyKeyReady}
              rows={1}
              className="w-full bg-transparent border-none outline-none text-sm text-white placeholder:text-white/20 resize-none max-h-24 leading-relaxed disabled:opacity-40 font-sans"
            />
          </div>
          <button onClick={send} disabled={!text.trim()||!anyKeyReady||sending}
            className="w-11 h-11 flex-shrink-0 rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/30 hover:scale-105 active:scale-95 transition-all disabled:opacity-30 disabled:hover:scale-100 disabled:cursor-not-allowed">
            {sending ? <Loader2 className="w-4 h-4 text-white animate-spin" /> : <Send className="w-4 h-4 text-white" strokeWidth={2.5} />}
          </button>
        </div>
      </div>

      {showEnv && <EnvParser onSend={sendEnv} onClose={() => setShowEnv(false)} disabled={!anyKeyReady} />}
    </div>
  )
}
