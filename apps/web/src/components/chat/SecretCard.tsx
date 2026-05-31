'use client'
import { useState, useEffect } from 'react'
import { Lock, Eye, EyeOff, Copy, Flame, Loader2, FileCode } from 'lucide-react'
import { cn, fmtTime } from '@/lib/utils'
import { DecryptedMessage } from '@/store/chat'
import { useToast } from '@/components/ui/Toast'

interface Props {
  msg: DecryptedMessage
  isMe: boolean
  onReveal: (id: string) => Promise<void>
  onMarkViewed: (id: string) => void
}

function useCountdown(expiresAt: string | null) {
  const [secs, setSecs] = useState<number | null>(null)
  useEffect(() => {
    if (!expiresAt) return
    function tick() {
      const diff = Math.max(0, Math.floor((new Date(expiresAt!).getTime() - Date.now()) / 1000))
      setSecs(diff)
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [expiresAt])
  return secs
}

function fmtSecs(s: number) {
  if (s <= 0) return 'expired'
  if (s < 60) return `${s}s`
  if (s < 3600) return `${Math.floor(s / 60)}m ${s % 60}s`
  return `${Math.floor(s / 3600)}h`
}

export function SecretCard({ msg, isMe, onReveal, onMarkViewed }: Props) {
  const [revealed, setRevealed] = useState(false)
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()
  const countdown = useCountdown(msg.ttlExpiresAt)
  const isEnv = msg.type === 'ENV'
  const [envVars, setEnvVars] = useState<Array<{key:string;value:string;revealed:boolean}>>([])

  async function toggle() {
    if (msg.destroyed) return
    if (revealed) { setRevealed(false); return }
    setLoading(true)
    await onReveal(msg.id)
    setLoading(false)
    setRevealed(true)
    if (msg.onetime) onMarkViewed(msg.id)
    if (isEnv && msg.plaintext) {
      const { parseEnvFile } = await import('@/lib/crypto')
      setEnvVars(parseEnvFile(msg.plaintext).map(v => ({ ...v, revealed: false })))
    }
  }

  function copyVal(val: string) {
    navigator.clipboard.writeText(val).catch(() => {})
    toast('Copied!', 'ok')
  }

  const isExpired = countdown !== null && countdown <= 0
  const ttlBadge = msg.onetime
    ? <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-md bg-rose-500/10 text-rose-300 border border-rose-500/20 flex items-center gap-1"><Flame className="w-2.5 h-2.5" /> 1× view</span>
    : countdown !== null
      ? <span className={cn('text-[9px] font-mono px-1.5 py-0.5 rounded-md border flex items-center gap-1', isExpired ? 'bg-rose-500/10 text-rose-300 border-rose-500/20' : 'bg-amber-500/10 text-amber-300 border-amber-500/15')}>
          ⏱ {fmtSecs(countdown)}
        </span>
      : null

  return (
    <div className={cn(
      'relative rounded-2xl border overflow-hidden transition-all select-none max-w-xs',
      msg.destroyed || isExpired ? 'opacity-50 cursor-default' : 'cursor-pointer hover:border-indigo-500/40',
      'bg-slate-900/80 border-indigo-500/20'
    )} onClick={toggle}>
      <div className="absolute inset-0 pointer-events-none hatch-overlay opacity-20" />

      <div className="flex items-center gap-2 px-3 py-2 border-b border-white/5">
        {isEnv ? <FileCode className="w-3 h-3 text-emerald-400 flex-shrink-0" /> : <Lock className="w-3 h-3 text-indigo-400 flex-shrink-0" />}
        <span className="text-[9.5px] font-mono font-bold flex-1" style={{ color: isEnv ? '#34d399' : '#818cf8' }}>
          {isEnv ? '.ENV FILE' : 'ENCRYPTED SECRET'}
        </span>
        {ttlBadge}
      </div>

      <div className="px-3 py-2.5">
        <p className="text-[10px] font-mono text-white/25 mb-2">
          {msg.destroyed ? 'Self-destructed' : isExpired ? 'TTL expired' : `IV: ${msg.iv.slice(0,8)}… · AES-256-GCM · tap to ${revealed ? 'hide' : 'decrypt'}`}
        </p>

        {revealed && isEnv && envVars.length > 0 ? (
          <div className="space-y-1" onClick={e => e.stopPropagation()}>
            {envVars.map((v, i) => (
              <div key={i} className="flex items-center gap-2 bg-black/30 rounded-lg px-2 py-1.5 group">
                <span className="text-[10px] font-mono font-bold text-indigo-300 w-28 truncate flex-shrink-0">{v.key}</span>
                <span className={cn('text-[10px] font-mono flex-1 truncate transition-all', v.revealed ? 'text-emerald-300' : 'blur-sm text-white/30 select-none')}>
                  {v.value}
                </span>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => setEnvVars(ev => ev.map((x,j) => j===i ? {...x,revealed:!x.revealed} : x))}
                    className="p-0.5 hover:bg-white/10 rounded transition-colors">
                    {v.revealed ? <EyeOff className="w-2.5 h-2.5 text-white/30" /> : <Eye className="w-2.5 h-2.5 text-white/30" />}
                  </button>
                  {v.revealed && (
                    <button onClick={() => copyVal(v.value)} className="p-0.5 hover:bg-white/10 rounded transition-colors">
                      <Copy className="w-2.5 h-2.5 text-white/30" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className={cn(
            'font-mono text-[10.5px] bg-black/40 border border-white/5 rounded-lg px-2.5 py-2',
            'transition-all duration-300 max-h-24 overflow-auto leading-relaxed whitespace-pre-wrap break-all',
            revealed && !msg.destroyed ? 'text-emerald-300 border-emerald-500/15' : 'blur-md text-white/30',
            msg.destroyed && 'text-rose-300/50 blur-0'
          )}>
            {msg.destroyed ? '[DESTROYED]' : isExpired ? '[TTL EXPIRED]' : revealed && msg.plaintext ? msg.plaintext : msg.ciphertext.slice(0, 56) + '…'}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between px-3 py-2 border-t border-white/5" onClick={e => e.stopPropagation()}>
        <button onClick={toggle} className="flex items-center gap-1 text-[9.5px] font-mono text-indigo-400 hover:text-indigo-300 transition-colors">
          {loading ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : revealed ? <EyeOff className="w-2.5 h-2.5" /> : <Eye className="w-2.5 h-2.5" />}
          {loading ? 'Decrypting…' : revealed ? 'Hide' : 'Reveal'}
        </button>
        {revealed && !msg.destroyed && !isEnv && (
          <button onClick={() => copyVal(msg.plaintext || '')} className="flex items-center gap-1 text-[9.5px] font-mono text-white/25 hover:text-white/60 transition-colors">
            <Copy className="w-2.5 h-2.5" /> Copy
          </button>
        )}
        <span className="text-[9px] font-mono text-white/15">{fmtTime(msg.createdAt)}</span>
      </div>
    </div>
  )
}
