import { Router, Response } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { requireAuth, AuthRequest } from '../middleware/auth'
import { asyncHandler } from '../lib/asyncHandler'

const router = Router()
router.use(requireAuth)

router.get('/me', asyncHandler(async (req: AuthRequest, res: Response) => {
  const user = await prisma.user.findUnique({ where: { id: req.user!.sub } })
  if (!user) { res.status(404).json({ error: 'Not found' }); return }
  res.json({ id: user.id, email: user.email, displayName: user.displayName, avatarInitials: user.avatarInitials, defaultTtl: user.defaultTtl, defaultOnetime: user.defaultOnetime })
}))

router.patch('/me', asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = z.object({
    displayName: z.string().min(1).max(50).optional(),
    defaultTtl: z.number().nullable().optional(),
    defaultOnetime: z.boolean().optional(),
  }).parse(req.body)
  const user = await prisma.user.update({ where: { id: req.user!.sub }, data })
  res.json({ id: user.id, email: user.email, displayName: user.displayName, avatarInitials: user.avatarInitials, defaultTtl: user.defaultTtl, defaultOnetime: user.defaultOnetime })
}))

export default router
