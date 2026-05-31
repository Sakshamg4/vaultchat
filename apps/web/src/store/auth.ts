import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { User } from '@/lib/api'

interface AuthStore {
  token: string | null
  user: User | null
  setAuth: (token: string, user: User) => void
  updateUser: (user: Partial<User>) => void
  clearAuth: () => void
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      token: null, user: null,
      setAuth: (token, user) => set({ token, user }),
      updateUser: (partial) => set(s => ({ user: s.user ? { ...s.user, ...partial } : null })),
      clearAuth: () => set({ token: null, user: null }),
    }),
    { name: 'vault-auth' }
  )
)
