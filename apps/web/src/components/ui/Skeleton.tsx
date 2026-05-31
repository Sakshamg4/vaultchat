import { cn } from '@/lib/utils'
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse bg-white/5 rounded-lg', className)} />
}
export function RoomSkeleton() {
  return (
    <div className="p-4 space-y-3">
      {[1,2,3].map(i => (
        <div key={i} className="flex gap-3 items-center">
          <Skeleton className="w-10 h-10 rounded-xl flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-2.5 w-48" />
          </div>
          <Skeleton className="h-2.5 w-8" />
        </div>
      ))}
    </div>
  )
}
export function MessageSkeleton() {
  return (
    <div className="space-y-4 p-4">
      {[1,2,3].map(i => (
        <div key={i} className={`flex gap-2 ${i % 2 === 0 ? 'flex-row-reverse' : ''}`}>
          <Skeleton className="w-7 h-7 rounded-lg flex-shrink-0" />
          <Skeleton className={`h-10 rounded-2xl ${i % 2 === 0 ? 'w-40' : 'w-56'}`} />
        </div>
      ))}
    </div>
  )
}
