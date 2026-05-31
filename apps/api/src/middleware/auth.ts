import { Request, Response, NextFunction } from 'express'
import { verifyToken, JWTPayload } from '../lib/jwt'
import { isTokenBlacklisted } from '../lib/redis'

export interface AuthRequest extends Request {
  user?: JWTPayload
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization
  if (!auth?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'No token provided' })
    return
  }
  try {
    const payload = await verifyToken(auth.slice(7))
    // Check token blacklist
    if (payload.jti && await isTokenBlacklisted(payload.jti)) {
      res.status(401).json({ error: 'Token revoked' })
      return
    }
    req.user = payload
    next()
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' })
  }
}
