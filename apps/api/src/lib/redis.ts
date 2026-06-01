import { Redis } from '@upstash/redis'
import { Ratelimit } from '@upstash/ratelimit'

// Falls back to in-memory if no Redis configured (dev mode)
let redis: Redis | null = null

if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
  redis = new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
  })
  console.log('[redis] Upstash connected')
} else {
  console.log('[redis] No Upstash configured — using in-memory fallback')
}

// In-memory fallback store
const memStore = new Map<string, { count: number; expires: number }>()

function memGet(key: string): number {
  const entry = memStore.get(key)
  if (!entry || entry.expires < Date.now()) { memStore.delete(key); return 0 }
  return entry.count
}

function memIncr(key: string, ttlMs: number): number {
  const entry = memStore.get(key)
  if (!entry || entry.expires < Date.now()) {
    const newCount = 1
    memStore.set(key, { count: newCount, expires: Date.now() + ttlMs })
    return newCount
  }
  entry.count++
  return entry.count
}

function memDel(key: string) { memStore.delete(key) }

// Unified rate limit check
export async function checkRateLimit(
  key: string,
  max: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number }> {
  if (redis) {
    try {
      const pipeline = redis.pipeline()
      pipeline.incr(key)
      pipeline.pttl(key)
      const [count, ttl] = await pipeline.exec() as [number, number]
      if (count === 1) await redis.pexpire(key, windowMs)
      const allowed = count <= max
      return { allowed, remaining: Math.max(0, max - count) }
    } catch {
      // Redis error — fail open (allow) in dev
    }
  }
  const count = memIncr(key, windowMs)
  return { allowed: count <= max, remaining: Math.max(0, max - count) }
}

// Account lockout
export async function getLockout(email: string): Promise<boolean> {
  const key = `lockout:${email.toLowerCase()}`
  if (redis) {
    try { return (await redis.exists(key)) === 1 }
    catch {}
  }
  return memGet(key) > 0
}

export async function recordFailedLogin(email: string): Promise<number> {
  const key = `fails:${email.toLowerCase()}`
  const lockKey = `lockout:${email.toLowerCase()}`
  if (redis) {
    try {
      const fails = await redis.incr(key)
      await redis.expire(key, 900) // 15 min window
      if (fails >= 5) {
        await redis.set(lockKey, '1', { ex: 900 })
      }
      return fails
    } catch {}
  }
  const count = memIncr(key, 900_000)
  if (count >= 5) memIncr(lockKey, 900_000)
  return count
}

export async function clearFailedLogins(email: string) {
  const key = `fails:${email.toLowerCase()}`
  const lockKey = `lockout:${email.toLowerCase()}`
  if (redis) {
    try { await redis.del(key, lockKey); return } catch {}
  }
  memDel(key); memDel(lockKey)
}

// Token blacklist (for logout)
export async function blacklistToken(jti: string, ttlSeconds: number) {
  const key = `blacklist:${jti}`
  if (redis) {
    try { await redis.set(key, '1', { ex: ttlSeconds }); return } catch {}
  }
  memIncr(key, ttlSeconds * 1000)
}

export async function isTokenBlacklisted(jti: string): Promise<boolean> {
  const key = `blacklist:${jti}`
  if (redis) {
    try { return (await redis.exists(key)) === 1 } catch {}
  }
  return memGet(key) > 0
}
