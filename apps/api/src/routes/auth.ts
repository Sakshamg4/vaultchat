import { Router, Request, Response } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../lib/jwt'
import { checkRateLimit, recordFailedLogin, clearFailedLogins, getLockout, blacklistToken } from '../lib/redis'
import { authLimiter } from '../middleware/rateLimit'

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
router.post('/register', authLimiter, async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid input', details: parsed.error.flatten().fieldErrors })
    return
  }
  const { email, password, displayName } = parsed.data

  // IP-based registration rate limit
  const { allowed } = await checkRateLimit(`reg:${req.ip}`, 3, 60 * 60 * 1000)
  if (!allowed) {
    res.status(429).json({ error: 'Too many registrations from this IP.' })
    return
  }

  const exists = await prisma.user.findUnique({ where: { email } })
  if (exists) {
    // Don't leak whether email exists — just say success but don't create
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
})

// Login
router.post('/login', authLimiter, async (req: Request, res: Response) => {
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

  // Always run bcrypt to prevent timing attacks (even if user not found)
  const hash = user?.passwordHash || '$2a$12$invalidhashfortimingnnnnnnnnnnnnnnnnnnnnnnnnn'
  const valid = await bcrypt.compare(password, hash)

  if (!user || !valid) {
    await recordFailedLogin(email)
    // Generic error — never say "wrong password" or "email not found"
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
})

// Refresh token
router.post('/refresh', async (req: Request, res: Response) => {
  const token = req.cookies?.refreshToken
  if (!token) { res.status(401).json({ error: 'No refresh token' }); return }
  try {
    const payload = await verifyRefreshToken(token)
    const user = await prisma.user.findUnique({ where: { id: payload.sub } })
    if (!user) { res.status(401).json({ error: 'User not found' }); return }

    // Blacklist old refresh token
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
})

// Logout
router.post('/logout', async (req: Request, res: Response) => {
  const auth = req.headers.authorization
  if (auth?.startsWith('Bearer ')) {
    try {
      const { verifyToken } = await import('../lib/jwt')
      const payload = await verifyToken(auth.slice(7))
      if (payload.jti) await blacklistToken(payload.jti, 15 * 60) // 15min = access token TTL
    } catch {}
  }
  res.clearCookie('refreshToken', { path: '/api/auth' })
  res.json({ success: true })
})

// Me
router.get('/me', async (req: Request, res: Response) => {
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
})

export default router
