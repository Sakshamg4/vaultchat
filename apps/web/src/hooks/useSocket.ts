'use client'
import { useEffect, useRef, useCallback, useState } from 'react'
import { io, Socket } from 'socket.io-client'
import { useAuthStore } from '@/store/auth'
import { useChatStore } from '@/store/chat'
import { deriveSessionKey, generateKeyPair, decrypt, deriveFingerprint, KeyPair } from '@/lib/crypto'
import { Message } from '@/lib/api'

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'

export function useSocket(roomId: string | null) {
  const socketRef = useRef<Socket | null>(null)
  const keyPairRef = useRef<KeyPair | null>(null)
  const [fingerprint, setFingerprint] = useState<string | null>(null)
  const [mitmWarning, setMitmWarning] = useState(false)
  // Track known peer keys to detect mid-session changes
  const knownPeerKeys = useRef<Map<string, string>>(new Map())

  const { token, user } = useAuthStore()
  const { addMessage, updateMessage, destroyMessage, setSessionKey, setPeerOnline, setPeerTyping, updateMember } = useChatStore()

  const tryDecrypt = useCallback(async (msg: Message) => {
    const store = useChatStore.getState()
    const sk = store.sessionKeys.get(msg.senderId)
    if (sk) {
      try {
        const plaintext = await decrypt(sk, msg.ciphertext, msg.iv)
        addMessage({ ...msg, plaintext })
        return
      } catch {}
    }
    addMessage({ ...msg, plaintext: '[Decryption failed]' })
  }, [addMessage])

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
      const kp = await generateKeyPair()
      keyPairRef.current = kp
      socket.emit('join_room', { roomId })
      socket.emit('public_key', { roomId, publicKey: kp.publicKeyHex })
    })

    socket.on('peer_public_key', async ({ userId, publicKey, displayName, avatarInitials }: {
      userId: string; publicKey: string; displayName: string; avatarInitials: string
    }) => {
      if (userId === user?.id) return

      // MITM detection: check if key changed mid-session
      const existingKey = knownPeerKeys.current.get(userId)
      if (existingKey && existingKey !== publicKey) {
        console.warn('[security] Peer key changed! Possible MITM attack.')
        setMitmWarning(true)
        return // Reject new key
      }
      knownPeerKeys.current.set(userId, publicKey)

      updateMember(userId, { publicKey, displayName, avatarInitials })
      if (keyPairRef.current) {
        const sk = await deriveSessionKey(keyPairRef.current.privateKey, publicKey)
        setSessionKey(userId, sk)
        // Derive and set fingerprint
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

    socket.on('error', ({ message }: { message: string }) => {
      console.warn('[socket error]', message)
    })

    return () => {
      socket.disconnect()
      socketRef.current = null
      knownPeerKeys.current.clear()
    }
  }, [token, roomId])

  const sendMessage = useCallback(async (
    text: string,
    type: 'TEXT' | 'SECRET' | 'ENV' | 'FILE',
    targetPeerId: string,
    opts?: { onetime?: boolean; ttlSeconds?: number }
  ) => {
    const sk = useChatStore.getState().sessionKeys.get(targetPeerId)
    if (!sk || !socketRef.current || !roomId) throw new Error('Not ready to send')
    const { encrypt } = await import('@/lib/crypto')
    const { ciphertext, iv } = await encrypt(sk, text)
    socketRef.current.emit('send_message', {
      roomId, ciphertext, iv, type,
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
