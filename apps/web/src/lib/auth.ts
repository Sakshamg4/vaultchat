import { useAuthStore } from '@/store/auth'

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

let refreshPromise: Promise<string | null> | null = null

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${BASE}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      })
      if (!res.ok) {
        useAuthStore.getState().clearAuth()
        return null
      }
      const { token } = await res.json()
      const { user } = useAuthStore.getState()
      if (user) useAuthStore.getState().setAuth(token, user)
      return token
    } catch {
      useAuthStore.getState().clearAuth()
      return null
    } finally {
      refreshPromise = null
    }
  })()
  return refreshPromise
}

// Auto-refresh token 2 minutes before expiry (JWT is 15min)
export function startTokenRefresh() {
  const REFRESH_INTERVAL = 13 * 60 * 1000 // 13 min
  const timer = setInterval(async () => {
    const { token } = useAuthStore.getState()
    if (token) await refreshAccessToken()
  }, REFRESH_INTERVAL)
  return () => clearInterval(timer)
}
