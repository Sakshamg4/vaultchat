'use client'
import { useState, useRef, useCallback } from 'react'
import { Upload, Eye, EyeOff, Copy, Send, X, FileCode } from 'lucide-react'
import { parseEnvFile } from '@/lib/crypto'
import { cn } from '@/lib/utils'
import { useToast } from '@/components/ui/Toast'

interface EnvVar { key: string; value: string; revealed: boolean }
interface Props {
  onSend: (content: string) => Promise<void>
  onClose: () => void
  disabled?: boolean
}

export function EnvParser({ onSend, onClose, disabled }: Props) {
  const [vars, setVars] = useState<EnvVar[]>([])
  const [raw, setRaw] = useState('')
  const [dragging, setDragging] = useState(false)
  const [sending, setSending] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const { toast } = useToast()

  function parse(text: string) {
    setRaw(text)
    const parsed = parseEnvFile(text)
    setVars(parsed.map(v => ({ ...v, revealed: false })))
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) { const r = new FileReader(); r.onload = ev => parse(ev.target?.result as string); r.readAsText(file) }
  }

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) { const r = new FileReader(); r.onload = ev => parse(ev.target?.result as string); r.readAsText(file) }
  }

  function toggleReveal(i: number) {
    setVars(v => v.map((x, idx) => idx === i ? { ...x, revealed: !x.revealed } : x))
  }

  function copyVal(val: string) {
    navigator.clipboard.writeText(val).catch(() => {})
    toast('Copied!', 'ok')
  }

  async function handleSend() {
    if (!vars.length || disabled) return
    setSending(true)
    try {
      await onSend(raw)
      toast('🔐 .env encrypted & sent', 'ok')
      onClose()
    } catch (e: any) { toast(e.message, 'err') }
    finally { setSending(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5">
          <FileCode className="w-4 h-4 text-emerald-400" />
          <span className="text-sm font-semibold flex-1">.env file share</span>
          {vars.length > 0 && <span className="text-[10px] font-mono text-white/30">{vars.length} variables</span>}
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-white/8 transition-colors">
            <X className="w-4 h-4 text-white/40" />
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
          {vars.length === 0 ? (
            <div
              onDragOver={e => { e.preventDefault(); setDragging(true) }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              className={cn('border-2 border-dashed rounded-xl p-6 text-center transition-all cursor-pointer', dragging ? 'border-indigo-500/60 bg-indigo-500/5' : 'border-white/10 hover:border-white/20')}
              onClick={() => fileRef.current?.click()}
            >
              <input ref={fileRef} type="file" accept=".env,.txt" className="hidden" onChange={onFileChange} />
              <Upload className="w-8 h-8 text-white/20 mx-auto mb-3" />
              <p className="text-sm font-medium text-white/60">Drop .env file or click to browse</p>
              <p className="text-xs text-white/25 mt-1">or paste below</p>
            </div>
          ) : (
            <div className="space-y-1">
              {vars.map((v, i) => (
                <div key={i} className="flex items-center gap-2 bg-black/30 border border-white/5 rounded-lg px-3 py-2 group">
                  <span className="text-[11px] font-mono font-bold text-indigo-300 flex-shrink-0 w-32 truncate">{v.key}</span>
                  <span className={cn('text-[11px] font-mono flex-1 truncate transition-all', v.revealed ? 'text-emerald-300 blur-0' : 'blur-sm text-white/40 select-none')}>
                    {v.value || '(empty)'}
                  </span>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => toggleReveal(i)} className="w-5 h-5 flex items-center justify-center rounded hover:bg-white/10 transition-colors">
                      {v.revealed ? <EyeOff className="w-3 h-3 text-white/40" /> : <Eye className="w-3 h-3 text-white/40" />}
                    </button>
                    {v.revealed && (
                      <button onClick={() => copyVal(v.value)} className="w-5 h-5 flex items-center justify-center rounded hover:bg-white/10 transition-colors">
                        <Copy className="w-3 h-3 text-white/40" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <button onClick={() => { setVars([]); setRaw('') }}
                className="w-full text-center text-[11px] text-white/25 hover:text-white/50 py-1 transition-colors">
                Clear and paste different file
              </button>
            </div>
          )}

          <textarea
            value={raw}
            onChange={e => parse(e.target.value)}
            placeholder="Or paste .env contents here…&#10;KEY=value&#10;API_SECRET=sk_live_..."
            rows={4}
            className="w-full bg-black/30 border border-white/8 rounded-xl px-3 py-2.5 text-[11px] font-mono text-white placeholder:text-white/15 outline-none focus:border-indigo-500/40 resize-none"
          />
        </div>

        <div className="flex gap-2 px-4 pb-4">
          <button onClick={onClose} className="flex-1 py-2.5 bg-white/5 border border-white/8 rounded-xl text-sm text-white/50 hover:text-white/70 transition-colors">
            Cancel
          </button>
          <button
            onClick={handleSend}
            disabled={!vars.length || disabled || sending}
            className="flex-1 py-2.5 bg-gradient-to-r from-indigo-500 to-violet-500 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed hover:opacity-90 transition-opacity"
          >
            {sending ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              : <Send className="w-4 h-4" />}
            Encrypt & send {vars.length > 0 && `(${vars.length} vars)`}
          </button>
        </div>
      </div>
    </div>
  )
}
