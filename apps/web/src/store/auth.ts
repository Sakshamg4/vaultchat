import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { User } from '@/lib/api'

interface AuthStore {
  token: string | null
  user: User | null
  _hasHydrated: boolean
  setAuth: (token: string, user: User) => void
  updateUser: (user: Partial<User>) => void
  clearAuth: () => void
  setHasHydrated: (state: boolean) => void
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      token: null, user: null, _hasHydrated: false,
      setAuth: (token, user) => set({ token, user }),
      updateUser: (partial) => set(s => ({ user: s.user ? { ...s.user, ...partial } : null })),
      clearAuth: () => set({ token: null, user: null }),
      setHasHydrated: (state) => set({ _hasHydrated: state }),
    }),
    { 
      name: 'vault-auth',
      onRehydrateStorage: (state) => {
        return () => state?.setHasHydrated(true)
      }
    }
  )
)
