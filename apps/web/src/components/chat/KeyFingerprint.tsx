'use client'
import { useState } from 'react'
import { ShieldCheck, ShieldAlert, Copy, ChevronDown, ChevronUp, X } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props {
  fingerprint: string | null
  peerName: string
  mitmWarning: boolean
  onDismissWarning: () => void
}

export function KeyFingerprint({ fingerprint, peerName, mitmWarning, onDismissWarning }: Props) {
  const [expanded, setExpanded] = useState(false)
  const [copied, setCopied] = useState(false)

  function copy() {
    if (!fingerprint) return
    navigator.clipboard.writeText(fingerprint).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (mitmWarning) {
    return (
      <div className="mx-4 mt-3 p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl">
        <div className="flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-xs font-bold text-rose-300 mb-1">⚠ Security warning — peer key changed</p>
            <p className="text-[11px] text-rose-300/70 leading-relaxed">
              {peerName}'s encryption key changed mid-session. This could indicate a MITM attack.
              Verify with {peerName} directly before sharing any secrets.
            </p>
          </div>
          <button onClick={onDismissWarning} className="flex-shrink-0 text-rose-400/50 hover:text-rose-300 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    )
  }

  if (!fingerprint) return null

  return (
    <div className="mx-4 mt-3">
      <button
        onClick={() => setExpanded(v => !v)}
        className="w-full flex items-center gap-2 px-3 py-2 bg-emerald-500/5 border border-emerald-500/12 rounded-xl hover:bg-emerald-500/8 transition-colors"
      >
        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
        <span className="text-[10px] font-mono text-emerald-300 flex-1 text-left">
          E2E verified · key fingerprint active
        </span>
        {expanded ? <ChevronUp className="w-3.5 h-3.5 text-emerald-400/50" /> : <ChevronDown className="w-3.5 h-3.5 text-emerald-400/50" />}
      </button>

      {expanded && (
        <div className="mt-1.5 px-3 py-3 bg-emerald-500/5 border border-emerald-500/10 rounded-xl">
          <p className="text-[10px] font-mono text-emerald-300/60 mb-2">
            Verify this code matches {peerName}'s screen via phone/voice call to confirm no interception.
          </p>
          <div className="flex items-center gap-3">
            <div className="flex-1 bg-black/30 border border-emerald-500/15 rounded-lg px-3 py-2 text-center">
              <p className="text-[9px] font-mono text-emerald-300/40 mb-1 tracking-widest">SESSION FINGERPRINT</p>
              <p className="text-lg font-mono font-bold text-emerald-300 tracking-widest">{fingerprint}</p>
            </div>
            <button onClick={copy}
              className={cn('flex items-center gap-1.5 px-3 py-2 rounded-lg border text-[10px] font-mono transition-all',
                copied ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-300' : 'bg-white/3 border-white/8 text-white/35 hover:text-white/60')}>
              <Copy className="w-3 h-3" />
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <p className="text-[9px] font-mono text-white/20 mt-2 text-center">
            Both users must see the same fingerprint for secure communication
          </p>
        </div>
      )}
    </div>
  )
}
