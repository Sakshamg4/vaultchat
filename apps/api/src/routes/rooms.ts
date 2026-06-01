import { Router, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { generateRoomCode } from '../lib/roomCode'
import { requireAuth, AuthRequest } from '../middleware/auth'
import { joinLimiter, createRoomLimiter } from '../middleware/rateLimit'
import { asyncHandler } from '../lib/asyncHandler'

const router = Router()
router.use(requireAuth)

const MAX_MSG_PER_ROOM = 1000
const MAX_FAILED_JOINS = 10

const roomSelect = {
  id: true, code: true, name: true, status: true,
  expiresAt: true, destroyedAt: true, createdAt: true,
  createdById: true, maxMembers: true, failedAttempts: true,
  members: {
    include: { user: { select: { id: true, displayName: true, avatarInitials: true } } }
  },
}

router.get('/', asyncHandler(async (req: AuthRequest, res: Response) => {
  const memberships = await prisma.roomMember.findMany({
    where: { userId: req.user!.sub },
    include: { room: { select: roomSelect } },
    orderBy: { joinedAt: 'desc' },
  })
  res.json(memberships.map((m: any) => m.room))
}))

router.post('/', createRoomLimiter, asyncHandler(async (req: AuthRequest, res: Response) => {
  const { name, maxMembers } = z.object({
    name: z.string().max(50).optional(),
    maxMembers: z.number().min(2).max(20).optional(),
  }).parse(req.body || {})

  const userId = req.user!.sub

  // Double-check room creation rate (per user)
  const recentRooms = await prisma.room.count({
    where: { createdById: userId, createdAt: { gte: new Date(Date.now() - 3_600_000) } },
  })
  if (recentRooms >= 3) {
    res.status(429).json({ error: 'Room creation limit reached (3 per hour).' })
    return
  }

  let code = generateRoomCode()
  for (let i = 0; i < 10; i++) {
    const exists = await prisma.room.findUnique({ where: { code } })
    if (!exists) break
    code = generateRoomCode()
  }

  const room = await prisma.room.create({
    data: {
      code, name: name || null,
      createdById: userId,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      maxMembers: maxMembers || 10,
      members: { create: { userId, publicKey: '', role: 'OWNER' } },
    },
    select: roomSelect,
  })
  res.status(201).json(room)
}))

router.post('/join', joinLimiter, asyncHandler(async (req: AuthRequest, res: Response) => {
  const parsed = z.object({ code: z.string().min(6).max(8).toUpperCase() }).safeParse(req.body)
  if (!parsed.success) { res.status(400).json({ error: 'Invalid code' }); return }
  const { code } = parsed.data
  const userId = req.user!.sub

  const room = await prisma.room.findUnique({
    where: { code },
    include: { members: true },
  })

  if (!room) {
    res.status(404).json({ error: 'Room not found' })
    return
  }
  if (room.status === 'EXPIRED' || room.expiresAt < new Date() || room.destroyedAt) {
    res.status(410).json({ error: 'Room has expired or been destroyed' })
    return
  }
  if (room.failedAttempts >= MAX_FAILED_JOINS && !room.members.find((m: any) => m.userId === userId)) {
    res.status(403).json({ error: 'Room locked due to too many failed attempts' })
    return
  }
  if (room.members.length >= room.maxMembers && !room.members.find((m: any) => m.userId === userId)) {
    // Increment failed attempts on full room
    await prisma.room.update({ where: { id: room.id }, data: { failedAttempts: { increment: 1 } } })
    res.status(403).json({ error: 'Room is full' })
    return
  }

  const existing = room.members.find((m: any) => m.userId === userId)
  if (!existing) {
    await prisma.roomMember.create({ data: { roomId: room.id, userId, publicKey: '' } })
    if (room.status === 'PENDING') {
      await prisma.room.update({ where: { id: room.id }, data: { status: 'ACTIVE' } })
    }
  }

  const full = await prisma.room.findUnique({ where: { id: room.id }, select: roomSelect })
  res.json(full)
}))

router.get('/:id', asyncHandler(async (req: AuthRequest, res: Response) => {
  const room = await prisma.room.findUnique({ where: { id: req.params.id }, select: roomSelect })
  if (!room) { res.status(404).json({ error: 'Not found' }); return }
  if (!room.members.some((m: any) => m.user.id === req.user!.sub)) { res.status(403).json({ error: 'Not a member' }); return }
  res.json(room)
}))

router.get('/:id/messages', asyncHandler(async (req: AuthRequest, res: Response) => {
  const room = await prisma.room.findUnique({ where: { id: req.params.id }, include: { members: true } })
  if (!room || !room.members.some((m: any) => m.userId === req.user!.sub)) {
    res.status(403).json({ error: 'Forbidden' }); return
  }
  const messages = await prisma.message.findMany({
    where: { roomId: req.params.id, viewedAt: null },
    include: { sender: { select: { id: true, displayName: true, avatarInitials: true } } },
    orderBy: { createdAt: 'asc' },
    take: MAX_MSG_PER_ROOM,
  })
  res.json(messages)
}))

router.delete('/:id', asyncHandler(async (req: AuthRequest, res: Response) => {
  const room = await prisma.room.findUnique({ where: { id: req.params.id }, include: { members: true } })
  if (!room) { res.status(404).json({ error: 'Not found' }); return }
  const member = room.members.find((m: any) => m.userId === req.user!.sub)
  if (!member || member.role !== 'OWNER') { res.status(403).json({ error: 'Only owner can destroy' }); return }
  await prisma.message.deleteMany({ where: { roomId: room.id } })
  await prisma.room.update({ where: { id: room.id }, data: { destroyedAt: new Date(), status: 'EXPIRED' } })
  res.json({ success: true })
}))

export default router
