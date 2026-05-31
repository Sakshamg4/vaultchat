'use client'
import { createContext, useContext, useState, useCallback, ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { CheckCircle, XCircle, X } from 'lucide-react'

type ToastType = 'ok' | 'err'
interface ToastItem { id: number; msg: string; type: ToastType }
interface ToastCtx { toast: (msg: string, type?: ToastType) => void }
const ToastContext = createContext<ToastCtx>({ toast: () => {} })
export const useToast = () => useContext(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const toast = useCallback((msg: string, type: ToastType = 'ok') => {
    const id = Date.now()
    setToasts(t => [...t, { id, msg, type }])
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3500)
  }, [])
  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="fixed bottom-5 right-4 z-50 flex flex-col gap-2 max-w-xs w-full pointer-events-none">
        {toasts.map(t => (
          <div key={t.id} className={cn(
            'flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-sm font-medium shadow-xl pointer-events-auto',
            'animate-in slide-in-from-bottom-2 fade-in duration-200',
            t.type === 'ok' ? 'bg-slate-900 border-white/10 text-white' : 'bg-rose-950 border-rose-500/30 text-rose-200'
          )}>
            {t.type === 'ok' ? <CheckCircle className="w-4 h-4 text-emerald-400 flex-shrink-0" /> : <XCircle className="w-4 h-4 text-rose-400 flex-shrink-0" />}
            <span className="flex-1 text-xs">{t.msg}</span>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
