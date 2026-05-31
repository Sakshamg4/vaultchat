import { cn } from '@/lib/utils'

const COLOR_MAP: Record<string, string> = {
  A:'bg-violet-500/15 text-violet-300', B:'bg-blue-500/15 text-blue-300',
  C:'bg-cyan-500/15 text-cyan-300',    D:'bg-emerald-500/15 text-emerald-300',
  E:'bg-teal-500/15 text-teal-300',    F:'bg-indigo-500/15 text-indigo-300',
  G:'bg-purple-500/15 text-purple-300',H:'bg-pink-500/15 text-pink-300',
  default:'bg-indigo-500/15 text-indigo-300',
}

function getColor(initials: string) {
  return COLOR_MAP[initials?.[0]?.toUpperCase()] || COLOR_MAP.default
}

interface AvatarProps { initials: string; size?: 'xs'|'sm'|'md'|'lg'; online?: boolean; className?: string }

export function Avatar({ initials, size = 'md', online, className }: AvatarProps) {
  const sizes = { xs:'w-6 h-6 text-[9px] rounded-md', sm:'w-8 h-8 text-[11px] rounded-lg', md:'w-10 h-10 text-sm rounded-xl', lg:'w-12 h-12 text-base rounded-xl' }
  return (
    <div className={cn('relative flex-shrink-0', className)}>
      <div className={cn('flex items-center justify-center font-bold font-mono border border-white/10', sizes[size], getColor(initials))}>
        {initials}
      </div>
      {online && <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-slate-950" />}
    </div>
  )
}
