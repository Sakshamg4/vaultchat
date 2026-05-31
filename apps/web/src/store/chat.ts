import { create } from 'zustand'
import { Message } from '@/lib/api'

export interface DecryptedMessage extends Message {
  plaintext?: string
  destroyed?: boolean
  envVars?: Array<{ key: string; value: string }>
}

interface ChatStore {
  messages: DecryptedMessage[]
  sessionKeys: Map<string, CryptoKey>
  peerOnline: Set<string>
  peerTyping: string | null
  members: Array<{ userId: string; displayName: string; avatarInitials: string; publicKey?: string }>
  addMessage: (msg: DecryptedMessage) => void
  setMessages: (msgs: DecryptedMessage[]) => void
  updateMessage: (id: string, update: Partial<DecryptedMessage>) => void
  destroyMessage: (id: string) => void
  setSessionKey: (peerId: string, key: CryptoKey) => void
  getSessionKey: (peerId: string) => CryptoKey | undefined
  setPeerOnline: (userId: string, online: boolean) => void
  setPeerTyping: (name: string | null) => void
  setMembers: (members: ChatStore['members']) => void
  updateMember: (userId: string, update: Partial<ChatStore['members'][0]>) => void
  reset: () => void
}

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: [],
  sessionKeys: new Map(),
  peerOnline: new Set(),
  peerTyping: null,
  members: [],
  addMessage: (msg) => set(s => ({ messages: [...s.messages, msg] })),
  setMessages: (messages) => set({ messages }),
  updateMessage: (id, update) => set(s => ({ messages: s.messages.map(m => m.id === id ? { ...m, ...update } : m) })),
  destroyMessage: (id) => set(s => ({ messages: s.messages.map(m => m.id === id ? { ...m, destroyed: true, plaintext: '[Secret destroyed]' } : m) })),
  setSessionKey: (peerId, key) => set(s => {
    const next = new Map(s.sessionKeys)
    next.set(peerId, key)
    return { sessionKeys: next }
  }),
  getSessionKey: (peerId) => get().sessionKeys.get(peerId),
  setPeerOnline: (userId, online) => set(s => {
    const next = new Set(s.peerOnline)
    online ? next.add(userId) : next.delete(userId)
    return { peerOnline: next }
  }),
  setPeerTyping: (name) => set({ peerTyping: name }),
  setMembers: (members) => set({ members }),
  updateMember: (userId, update) => set(s => ({
    members: s.members.map(m => m.userId === userId ? { ...m, ...update } : m)
  })),
  reset: () => set({ messages: [], sessionKeys: new Map(), peerOnline: new Set(), peerTyping: null, members: [] }),
}))
