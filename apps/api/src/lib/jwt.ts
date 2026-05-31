import { SignJWT, jwtVerify } from 'jose'
import { randomUUID } from 'crypto'

export interface JWTPayload {
  sub: string
  email: string
  displayName: string
  jti?: string
}

const accessSecret = () => new TextEncoder().encode(
  process.env.JWT_SECRET || 'dev-secret-change-in-prod-min-32-chars!!'
)
const refreshSecret = () => new TextEncoder().encode(
  (process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET || 'dev-refresh-secret') + '-refresh'
)

export async function signAccessToken(payload: Omit<JWTPayload, 'jti'>): Promise<string> {
  return new SignJWT({ ...payload, jti: randomUUID() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('15m')
    .sign(accessSecret())
}

export async function signRefreshToken(payload: Omit<JWTPayload, 'jti'>): Promise<string> {
  return new SignJWT({ ...payload, jti: randomUUID() })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(refreshSecret())
}

export async function verifyToken(token: string): Promise<JWTPayload> {
  const { payload } = await jwtVerify(token, accessSecret())
  return payload as unknown as JWTPayload
}

export async function verifyRefreshToken(token: string): Promise<JWTPayload> {
  const { payload } = await jwtVerify(token, refreshSecret())
  return payload as unknown as JWTPayload
}

// Legacy: keep signToken for backwards compat
export const signToken = signAccessToken
