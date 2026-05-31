import { prisma } from './prisma'

export function startTtlCron() {
  async function cleanup() {
    const now = new Date()
    try {
      // Delete expired messages
      const expired = await prisma.message.findMany({
        where: { ttlExpiresAt: { lte: now }, viewedAt: null },
        select: { id: true, roomId: true },
      })
      if (expired.length > 0) {
        await prisma.message.updateMany({
          where: { id: { in: expired.map((m: any) => m.id) } },
          data: { viewedAt: now },
        })
        console.log(`[cron] marked ${expired.length} messages as expired`)
      }

      // Delete expired files metadata
      await prisma.file.deleteMany({ where: { ttlExpiresAt: { lte: now } } })

      // Expire rooms past their expiry date
      await prisma.room.updateMany({
        where: { expiresAt: { lte: now }, status: { not: 'EXPIRED' }, destroyedAt: null },
        data: { status: 'EXPIRED' },
      })
    } catch (e) {
      console.error('[cron] cleanup error:', e)
    }
  }

  setInterval(cleanup, 30_000)
  cleanup()
  console.log('[cron] TTL cleanup started (every 30s)')
}
