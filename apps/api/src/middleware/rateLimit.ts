import { Request, Response, NextFunction } from 'express'
import { checkRateLimit } from '../lib/redis'

type RateLimitOptions = {
  max: number
  windowMs: number
  keyFn?: (req: Request) => string
  message?: string
}

export function rateLimit({ max, windowMs, keyFn, message }: RateLimitOptions) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const key = keyFn ? keyFn(req) : `rl:${req.ip}:${req.path}`
    const { allowed, remaining } = await checkRateLimit(key, max, windowMs)
    // console.log(`[rate-limit] key=${key} allowed=${allowed} remaining=${remaining}`)
    res.setHeader('X-RateLimit-Limit', max)
    res.setHeader('X-RateLimit-Remaining', remaining)
    if (!allowed) {
      res.status(429).json({ error: message || 'Too many requests. Please slow down.' })
      return
    }
    next()
  }
}

// Specific limiters
export const loginLimiter = rateLimit({
  max: 5,
  windowMs: 15 * 60 * 1000,
  keyFn: (req) => `login:${req.ip}`,
  message: 'Too many login attempts. Try again in 15 minutes.',
})

export const registerLimiter = rateLimit({
  max: 3,
  windowMs: 60 * 60 * 1000,
  keyFn: (req) => `reg_ip:${req.ip}`,
  message: 'Too many registrations from this IP. Try again in 1 hour.',
})

export const joinLimiter = rateLimit({
  max: 10,
  windowMs: 10 * 60 * 1000,
  keyFn: (req) => `join:${req.ip}`,
  message: 'Too many join attempts. Try again in 10 minutes.',
})

export const createRoomLimiter = rateLimit({
  max: 3,
  windowMs: 60 * 60 * 1000,
  keyFn: (req: any) => `create:${req.user?.sub || req.ip}`,
  message: 'Room creation limit reached (3 per hour).',
})
