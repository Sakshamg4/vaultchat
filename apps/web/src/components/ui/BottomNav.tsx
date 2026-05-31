'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MessageSquare, Settings, Plus } from 'lucide-react'
import { cn } from '@/lib/utils'

interface Props { onCreateRoom: () => void }

export function BottomNav({ onCreateRoom }: Props) {
  const path = usePathname()
  const tabs = [
    { href: '/', icon: MessageSquare, label: 'Rooms' },
    { href: '/settings', icon: Settings, label: 'Settings' },
  ]
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 lg:hidden bg-slate-950/95 backdrop-blur-xl border-t border-white/5 safe-bottom">
      <div className="flex items-center">
        {tabs.map(({ href, icon: Icon, label }, i) => {
          const active = path === href
          return (
            <Link key={href} href={href} className={cn(
              'flex-1 flex flex-col items-center gap-1 py-3 transition-colors',
              i === 0 && 'border-r border-white/5',
              active ? 'text-indigo-400' : 'text-white/30 hover:text-white/60'
            )}>
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{label}</span>
            </Link>
          )
        })}
        <button onClick={onCreateRoom}
          className="absolute left-1/2 -translate-x-1/2 -top-5 w-12 h-12 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-full flex items-center justify-center shadow-lg shadow-indigo-500/40 hover:scale-105 active:scale-95 transition-transform">
          <Plus className="w-5 h-5 text-white" strokeWidth={2.5} />
        </button>
      </div>
    </div>
  )
}
