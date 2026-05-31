const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

async function req<T>(path: string, options?: RequestInit, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (token) headers['Authorization'] = `Bearer ${token}`
  const res = await fetch(`${BASE}/api${path}`, { ...options, headers: { ...headers, ...(options?.headers as Record<string,string> || {}) } })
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
