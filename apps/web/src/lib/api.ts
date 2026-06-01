import { useAuthStore } from '@/store/auth'

const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

let isRefreshing = false
let refreshSubscribers: ((token: string) => void)[] = []

function subscribeTokenRefresh(cb: (token: string) => void) {
  refreshSubscribers.push(cb)
}

function onRefreshed(token: string) {
  refreshSubscribers.map(cb => cb(token))
  refreshSubscribers = []
}

async function req<T>(path: string, options?: RequestInit, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  const currentToken = token || useAuthStore.getState().token
  if (currentToken) headers['Authorization'] = `Bearer ${currentToken}`
  
  const res = await fetch(`${BASE}/api${path}`, { 
    ...options, 
    credentials: 'include',
    headers: { ...headers, ...(options?.headers as Record<string,string> || {}) } 
  })

  // Handle 401 Unauthorized - try to refresh token
  if (res.status === 401 && path !== '/auth/refresh' && path !== '/auth/login' && path !== '/auth/register') {
    if (!isRefreshing) {
      isRefreshing = true
      try {
        const refreshRes = await fetch(`${BASE}/api/auth/refresh`, { method: 'POST', credentials: 'include' })
        if (refreshRes.ok) {
          const { token: newToken } = await refreshRes.json()
          const user = useAuthStore.getState().user
          if (user) useAuthStore.getState().setAuth(newToken, user)
          isRefreshing = false
          onRefreshed(newToken)
          return req<T>(path, options, newToken)
        } else {
           // Refresh failed - log out
           useAuthStore.getState().clearAuth()
        }
      } catch (e) {
        isRefreshing = false
        refreshSubscribers = []
        throw e
      } finally {
        isRefreshing = false
      }
    } else {
      // Wait for refresh to complete
      return new Promise<T>((resolve) => {
        subscribeTokenRefresh((newToken) => {
          resolve(req<T>(path, options, newToken))
        })
      })
    }
  }

  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

export const api = {
  auth: {
    register: (b: { email: string; password: string; displayName: string }) =>
      req<{ token: string; user: User }>('/auth/register', { method: 'POST', body: JSON.stringify(b) }),
    login: (b: { email: string; password: string }) =>
      req<{ token: string; user: User }>('/auth/login', { method: 'POST', body: JSON.stringify(b) }),
    me: (t: string) => req<User>('/auth/me', {}, t),
    refresh: () => req<{ token: string }>('/auth/refresh', { method: 'POST', credentials: 'include' }),
  },
  users: {
    updateSettings: (b: { defaultTtl?: number | null; defaultOnetime?: boolean }, t: string) =>
      req<User>('/users/me', { method: 'PATCH', body: JSON.stringify(b) }, t),
  },
  rooms: {
    list: (t: string) => req<Room[]>('/rooms', {}, t),
    create: (b: { name?: string; maxMembers?: number }, t: string) =>
      req<Room>('/rooms', { method: 'POST', body: JSON.stringify(b) }, t),
    join: (code: string, t: string) =>
      req<Room>('/rooms/join', { method: 'POST', body: JSON.stringify({ code }) }, t),
    get: (id: string, t: string) => req<Room>(`/rooms/${id}`, {}, t),
    messages: (id: string, t: string) => req<Message[]>(`/rooms/${id}/messages`, {}, t),
    destroy: (id: string, t: string) =>
      req<{ success: boolean }>(`/rooms/${id}`, { method: 'DELETE' }, t),
  },
  files: {
    register: (b: { roomId: string; encryptedName: string; encryptedSize: string; mimeType?: string; iv: string; ttlSeconds?: number }, t: string) =>
      req<{ fileId: string; storageKey: string }>('/files/upload-url', { method: 'POST', body: JSON.stringify(b) }, t),
    get: (id: string, t: string) => req<FileRecord>(`/files/${id}`, {}, t),
  },
}

export interface User { id: string; email: string; displayName: string; avatarInitials: string; defaultTtl?: number | null; defaultOnetime?: boolean }
export interface RoomMember { id: string; userId: string; role: string; publicKey: string; joinedAt: string; user: { id: string; displayName: string; avatarInitials: string } }
export interface Room { id: string; code: string; name: string | null; status: string; expiresAt: string; createdById: string; maxMembers: number; destroyedAt: string | null; createdAt: string; members: RoomMember[] }
export interface Message { id: string; roomId: string; senderId: string; type: 'TEXT' | 'SECRET' | 'ENV' | 'FILE'; ciphertext: string; iv: string; onetime: boolean; ttlSeconds: number | null; ttlExpiresAt: string | null; viewedAt: string | null; createdAt: string; sender: { id: string; displayName: string; avatarInitials: string } }
export interface FileRecord { id: string; roomId: string; uploaderId: string; storageKey: string; encryptedName: string; encryptedSize: string; mimeType: string | null; iv: string; createdAt: string }
