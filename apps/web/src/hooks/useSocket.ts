'use client'
import { useEffect, useRef, useCallback, useState } from 'react'
import { io, Socket } from 'socket.io-client'
import { useAuthStore } from '@/store/auth'
import { useChatStore } from '@/store/chat'
import { deriveSessionKey, generateKeyPair, decrypt, deriveFingerprint, KeyPair, encrypt } from '@/lib/crypto'
import { Message } from '@/lib/api'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

export function useSocket(roomId: string | null) {
  const socketRef = useRef<Socket | null>(null)
  const keyPairRef = useRef<KeyPair | null>(null)
  const [fingerprint, setFingerprint] = useState<string | null>(null)
  const [mitmWarning, setMitmWarning] = useState(false)
  const knownPeerKeys = useRef<Map<string, string>>(new Map())

  const { token, user } = useAuthStore()
  const { addMessage, updateMessage, destroyMessage, setSessionKey, setPeerOnline, setPeerTyping, updateMember } = useChatStore()

  useEffect(() => {
    if (!roomId) { keyPairRef.current = null; return }
    if (!keyPairRef.current) {
      generateKeyPair().then(async kp => {
        keyPairRef.current = kp
        // Derive session key for self (to read own messages in history)
        if (user?.id) {
          const selfSk = await deriveSessionKey(kp.privateKey, kp.publicKeyHex)
          setSessionKey(user.id, selfSk)
        }
        if (socketRef.current?.connected) {
          socketRef.current.emit('public_key', { roomId, publicKey: kp.publicKeyHex })
        }
      })
    }
  }, [roomId, user?.id, setSessionKey])

  const tryDecrypt = useCallback(async (msg: Message) => {
    const store = useChatStore.getState()
    
    if (msg.iv === 'multi') {
      try {
        const payload = JSON.parse(msg.ciphertext)
        const entry = payload[user?.id || '']
        if (entry) {
          const sk = store.sessionKeys.get(msg.senderId === user?.id ? user.id : msg.senderId)
          // Wait, if I sent it, I need the session key I used to encrypt for myself.
          // In this pairwise model, everyone encrypts for everyone ELSE + THEMSELVES.
          const decryptionKey = store.sessionKeys.get(user?.id || '')
          if (decryptionKey) {
             // If I am the sender, I encrypted for myself using my own session key.
             // If someone else is the sender, they encrypted for me using OUR shared session key.
             // Actually, the sender's session key for ME is the same as MY session key for THEM.
             const sk = store.sessionKeys.get(msg.senderId)
             if (sk) {
               const plaintext = await decrypt(sk, entry.ct, entry.iv)
               addMessage({ ...msg, plaintext })
               return
             }
          }
        }
      } catch (e) {
        console.error('[decrypt] Failed to parse multi-recipient payload', e)
      }
    } else {
      const sk = store.sessionKeys.get(msg.senderId)
      if (sk) {
        try {
          const plaintext = await decrypt(sk, msg.ciphertext, msg.iv)
          addMessage({ ...msg, plaintext })
          return
        } catch {}
      }
    }
    addMessage({ ...msg, plaintext: '[Decryption failed]' })
  }, [addMessage, user?.id])

  useEffect(() => {
    if (!token || !roomId) return
    const socket = io(API_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    })
    socketRef.current = socket

    socket.on('connect', async () => {
      socket.emit('join_room', { roomId })
      if (keyPairRef.current) {
        socket.emit('public_key', { roomId, publicKey: keyPairRef.current.publicKeyHex })
      }
    })

    socket.on('peer_public_key', async ({ userId, publicKey, displayName, avatarInitials }: {
      userId: string; publicKey: string; displayName: string; avatarInitials: string
    }) => {
      if (userId === user?.id) return
      const existingKey = knownPeerKeys.current.get(userId)
      if (existingKey && existingKey !== publicKey) {
        setMitmWarning(true)
        return
      }
      knownPeerKeys.current.set(userId, publicKey)
      updateMember(userId, { publicKey, displayName, avatarInitials })
      if (keyPairRef.current) {
        const sk = await deriveSessionKey(keyPairRef.current.privateKey, publicKey)
        setSessionKey(userId, sk)
        const fp = await deriveFingerprint(keyPairRef.current.publicKeyHex, publicKey)
        setFingerprint(fp)
      }
    })

    socket.on('member_online', ({ userId, displayName, avatarInitials }: any) => {
      if (userId === user?.id) return
      setPeerOnline(userId, true)
      updateMember(userId, { displayName, avatarInitials })
    })

    socket.on('peer_typing', ({ userId, isTyping, displayName }: any) => {
      if (userId !== user?.id) setPeerTyping(isTyping ? displayName : null)
    })

    socket.on('new_message', async (msg: Message) => {
      await tryDecrypt(msg)
    })

    socket.on('message_destroyed', ({ messageId }: { messageId: string }) => destroyMessage(messageId))
    socket.on('room_destroyed', () => { window.location.href = '/?destroyed=1' })

    socket.on('room_state', async ({ room, onlineMembers }: any) => {
      const others = room.members.filter((m: any) => m.userId !== user?.id)
      for (const m of others) {
        updateMember(m.userId, { displayName: m.user.displayName, avatarInitials: m.user.avatarInitials, publicKey: m.publicKey })
        if (m.publicKey && keyPairRef.current) {
          knownPeerKeys.current.set(m.userId, m.publicKey)
          const sk = await deriveSessionKey(keyPairRef.current.privateKey, m.publicKey)
          setSessionKey(m.userId, sk)
          const fp = await deriveFingerprint(keyPairRef.current.publicKeyHex, m.publicKey)
          setFingerprint(fp)
        }
        if (onlineMembers.includes(m.userId)) setPeerOnline(m.userId, true)
      }
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
      knownPeerKeys.current.clear()
    }
  }, [token, roomId, user?.id, addMessage, destroyMessage, setPeerOnline, setPeerTyping, setSessionKey, updateMember, tryDecrypt])

  const sendMessage = useCallback(async (
    text: string,
    type: 'TEXT' | 'SECRET' | 'ENV' | 'FILE',
    _targetPeerId: string, 
    opts?: { onetime?: boolean; ttlSeconds?: number }
  ) => {
    if (!socketRef.current || !roomId) throw new Error('Not connected')
    
    const store = useChatStore.getState()
    const payload: Record<string, { ct: string; iv: string }> = {}
    
    // Encrypt for EVERYONE (peers + self)
    const promises = Array.from(store.sessionKeys.entries()).map(async ([recipientId, sk]) => {
      const { ciphertext, iv } = await encrypt(sk, text)
      payload[recipientId] = { ct: ciphertext, iv }
    })

    await Promise.all(promises)

    if (Object.keys(payload).length === 0 && store.members.length > 1) {
      throw new Error('No peer keys ready for encryption')
    }

    socketRef.current.emit('send_message', {
      roomId, 
      payload: JSON.stringify(payload),
      type,
      onetime: opts?.onetime || false,
      ttlSeconds: opts?.ttlSeconds || null,
    })
  }, [roomId])

  const emitTyping = useCallback((isTyping: boolean) => {
    socketRef.current?.emit('typing', { roomId, isTyping })
  }, [roomId])

  const markViewed = useCallback((messageId: string) => {
    socketRef.current?.emit('mark_viewed', { messageId, roomId })
  }, [roomId])

  return { sendMessage, emitTyping, markViewed, fingerprint, mitmWarning, dismissMitmWarning: () => setMitmWarning(false) }
}
