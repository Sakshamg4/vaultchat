'use client'
import { Clock } from 'lucide-react'
import { cn } from '@/lib/utils'

const OPTIONS = [
  { label: 'No expiry', value: 0 },
  { label: '30s', value: 30 },
  { label: '5 min', value: 300 },
  { label: '1 hr', value: 3600 },
  { label: '24 hr', value: 86400 },
]

interface Props { value: number; onChange: (v: number) => void }

export function TtlPicker({ value, onChange }: Props) {
  return (
    <div className="flex items-center gap-1.5">
      <Clock className="w-3 h-3 text-white/30 flex-shrink-0" />
      <div className="flex gap-1 flex-wrap">
        {OPTIONS.map(opt => (
          <button key={opt.value} onClick={() => onChange(opt.value)}
            className={cn('px-2 py-0.5 rounded-md text-[10px] font-mono border transition-all',
              value === opt.value
                ? 'bg-amber-500/10 border-amber-500/25 text-amber-300'
                : 'bg-white/3 border-white/8 text-white/30 hover:text-white/60')}>
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}
