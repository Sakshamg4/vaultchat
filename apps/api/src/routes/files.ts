import { Router, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth, AuthRequest } from '../middleware/auth'
import { asyncHandler } from '../lib/asyncHandler'

const router = Router()
router.use(requireAuth)

router.post('/upload-url', asyncHandler(async (req: AuthRequest, res: Response) => {
  const { roomId, encryptedName, encryptedSize, mimeType, iv, ttlSeconds } = z.object({
    roomId: z.string(),
    encryptedName: z.string(),
    encryptedSize: z.string(),
    mimeType: z.string().optional(),
    iv: z.string(),
    ttlSeconds: z.number().optional(),
  }).parse(req.body)

  const room = await prisma.room.findUnique({ where: { id: roomId }, include: { members: true } })
  if (!room || !room.members.some((m: any) => m.userId === req.user!.sub)) {
    res.status(403).json({ error: 'Not a member' }); return
  }

  const storageKey = `rooms/${roomId}/${req.user!.sub}/${Date.now()}`
  const ttlExpiresAt = ttlSeconds ? new Date(Date.now() + ttlSeconds * 1000) : null

  const file = await prisma.file.create({
    data: {
      roomId, uploaderId: req.user!.sub,
      storageKey, encryptedName, encryptedSize,
      mimeType: mimeType || null, iv,
      ttlSeconds: ttlSeconds || null,
      ttlExpiresAt,
    },
  })

  res.json({ fileId: file.id, storageKey })
}))

router.get('/:fileId', asyncHandler(async (req: AuthRequest, res: Response) => {
  const file = await prisma.file.findUnique({
    where: { id: req.params.fileId },
    include: { room: { include: { members: true } } },
  })
  if (!file) { res.status(404).json({ error: 'Not found' }); return }
  if (!file.room.members.some((m: any) => m.userId === req.user!.sub)) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  res.json(file)
}))

export default router
