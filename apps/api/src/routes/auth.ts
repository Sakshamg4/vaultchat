import { Router, Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../lib/jwt'
import { recordFailedLogin, clearFailedLogins, getLockout, blacklistToken } from '../lib/redis'
import { loginLimiter, registerLimiter } from '../middleware/rateLimit'
import { asyncHandler } from '../lib/asyncHandler'

const router = Router()

const registerSchema = z.object({
  email: z.string().email().max(255).toLowerCase(),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(50).regex(/^[\w\s\-'.]+$/, 'Invalid characters in name'),
})

const loginSchema = z.object({
  email: z.string().email().max(255).toLowerCase(),
  password: z.string().min(1).max(128),
})

function getInitials(name: string): string {
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
}

function safeUser(user: { id: string; email: string; displayName: string; avatarInitials: string }) {
  return { id: user.id, email: user.email, displayName: user.displayName, avatarInitials: user.avatarInitials }
}

// Register
router.post('/register', registerLimiter, asyncHandler(async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors })
    return
  }
  const { email, password, displayName } = parsed.data

  const exists = await prisma.user.findUnique({ where: { email } })
  if (exists) {
    res.status(409).json({ error: 'Account creation failed. Check your details.' })
    return
  }

  const passwordHash = await bcrypt.hash(password, 12)
  const user = await prisma.user.create({
    data: { email, passwordHash, displayName, avatarInitials: getInitials(displayName) },
  })

  const accessToken = await signAccessToken({ sub: user.id, email: user.email, displayName: user.displayName })
  const refreshToken = await signRefreshToken({ sub: user.id, email: user.email, displayName: user.displayName })

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  })

  res.status(201).json({ token: accessToken, user: safeUser(user) })
}))

// Login
router.post('/login', loginLimiter, asyncHandler(async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(401).json({ error: 'Invalid email or password' })
    return
  }
  const { email, password } = parsed.data

  // Check lockout first
  const locked = await getLockout(email)
  if (locked) {
    res.status(429).json({ error: 'Account temporarily locked. Try again in 15 minutes.' })
    return
  }

  const user = await prisma.user.findUnique({ where: { email } })

  const hash = user?.passwordHash || '$2a$12$invalidhashfortimingnnnnnnnnnnnnnnnnnnnnnnnnn'
  const valid = await bcrypt.compare(password, hash)

  if (!user || !valid) {
    await recordFailedLogin(email)
    res.status(401).json({ error: 'Invalid email or password' })
    return
  }

  await clearFailedLogins(email)

  const accessToken = await signAccessToken({ sub: user.id, email: user.email, displayName: user.displayName })
  const refreshToken = await signRefreshToken({ sub: user.id, email: user.email, displayName: user.displayName })

  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/api/auth',
  })

  res.json({ token: accessToken, user: safeUser(user) })
}))

// Refresh token
router.post('/refresh', asyncHandler(async (req: Request, res: Response) => {
  const token = req.cookies?.refreshToken
  if (!token) { res.status(401).json({ error: 'No refresh token' }); return }
  try {
    const payload = await verifyRefreshToken(token)
    const user = await prisma.user.findUnique({ where: { id: payload.sub } })
    if (!user) { res.status(401).json({ error: 'User not found' }); return }

    if (payload.jti) await blacklistToken(payload.jti, 7 * 24 * 60 * 60)

    const accessToken = await signAccessToken({ sub: user.id, email: user.email, displayName: user.displayName })
    const newRefreshToken = await signRefreshToken({ sub: user.id, email: user.email, displayName: user.displayName })

    res.cookie('refreshToken', newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: '/api/auth',
    })
    res.json({ token: accessToken })
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' })
  }
}))

// Logout
router.post('/logout', asyncHandler(async (req: Request, res: Response) => {
  const auth = req.headers.authorization
  if (auth?.startsWith('Bearer ')) {
    try {
      const { verifyToken } = await import('../lib/jwt')
      const payload = await verifyToken(auth.slice(7))
      if (payload.jti) await blacklistToken(payload.jti, 15 * 60)
    } catch {}
  }
  res.clearCookie('refreshToken', { path: '/api/auth' })
  res.json({ success: true })
}))

// Me
router.get('/me', asyncHandler(async (req: Request, res: Response) => {
  const auth = req.headers.authorization
  if (!auth?.startsWith('Bearer ')) { res.status(401).json({ error: 'No token' }); return }
  try {
    const { verifyToken } = await import('../lib/jwt')
    const payload = await verifyToken(auth.slice(7))
    const user = await prisma.user.findUnique({ where: { id: payload.sub } })
    if (!user) { res.status(404).json({ error: 'Not found' }); return }
    res.json(safeUser(user))
  } catch {
    res.status(401).json({ error: 'Invalid token' })
  }
}))

export default router
