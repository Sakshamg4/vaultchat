import { InputHTMLAttributes, forwardRef } from 'react'
import { cn } from '@/lib/utils'

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, ...props }, ref) => (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-medium text-white/60 tracking-wide">{label}</label>}
      <input
        ref={ref}
        className={cn(
          'w-full bg-white/5 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-white/25',
          'outline-none focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/10 transition-all',
          error && 'border-rose-500/50 focus:border-rose-500/60 focus:ring-rose-500/10',
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  )
)
Input.displayName = 'Input'
