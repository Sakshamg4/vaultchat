import { Server, Socket } from 'socket.io'
import { verifyToken } from '../lib/jwt'
import { prisma } from '../lib/prisma'
import { checkRateLimit } from '../lib/redis'

interface AuthSocket extends Socket {
  userId?: string
  displayName?: string
  avatarInitials?: string
}

const MAX_CIPHERTEXT_BYTES = 512 * 1024   // 512 KB
const MAX_MSGS_PER_ROOM = 1000
const MAX_MSGS_PER_SEC = 10

export function setupSocket(io: Server) {
  io.use(async (socket: AuthSocket, next) => {
    const token = socket.handshake.auth?.token
    if (!token) return next(new Error('No token'))
    try {
      const payload = await verifyToken(token)
      socket.userId = payload.sub
      socket.displayName = payload.displayName
      const user = await prisma.user.findUnique({ where: { id: payload.sub } })
      socket.avatarInitials = user?.avatarInitials || '??'
      next()
    } catch { next(new Error('Invalid token')) }
  })

  io.on('connection', (socket: AuthSocket) => {
    // Per-socket message rate counter
    let msgCount = 0
    const msgReset = setInterval(() => { msgCount = 0 }, 1000)
    socket.on('disconnect', () => clearInterval(msgReset))

    socket.on('join_room', async ({ roomId }: { roomId: string }) => {
      if (!roomId || typeof roomId !== 'string') return
      const room = await prisma.room.findUnique({
        where: { id: roomId },
        include: { members: { include: { user: { select: { id: true, displayName: true, avatarInitials: true } } } } },
      })
      if (!room || !room.members.some((m: any) => m.userId === socket.userId)) {
        return socket.emit('error', { message: 'Not a member' })
      }
      socket.join(roomId)
      socket.to(roomId).emit('member_online', {
        userId: socket.userId, displayName: socket.displayName, avatarInitials: socket.avatarInitials,
      })
      const sockets = await io.in(roomId).fetchSockets()
      const onlineIds = (sockets as any[]).map((s: any) => s.userId).filter(Boolean)
      socket.emit('room_state', { room, onlineMembers: onlineIds })
    })

    socket.on('public_key', async ({ roomId, publicKey }: { roomId: string; publicKey: string }) => {
      if (!roomId || !publicKey || typeof publicKey !== 'string') return
      // Validate public key is a valid hex string (P-256 raw key = 65 bytes = 130 hex chars)
      if (!/^[0-9a-f]{130}$/i.test(publicKey)) {
        return socket.emit('error', { message: 'Invalid public key format' })
      }
      await prisma.roomMember.updateMany({
        where: { roomId, userId: socket.userId },
        data: { publicKey },
      })
      socket.to(roomId).emit('peer_public_key', {
        userId: socket.userId, publicKey,
        displayName: socket.displayName, avatarInitials: socket.avatarInitials,
      })
      const members = await prisma.roomMember.findMany({
        where: { roomId, NOT: { userId: socket.userId } },
        include: { user: { select: { id: true, displayName: true, avatarInitials: true } } },
      })
      for (const m of members) {
        if (m.publicKey) {
          socket.emit('peer_public_key', {
            userId: m.userId, publicKey: m.publicKey,
            displayName: m.user.displayName, avatarInitials: m.user.avatarInitials,
          })
        }
      }
    })

    socket.on('send_message', async ({ roomId, ciphertext, iv, type, onetime, ttlSeconds }: {
      roomId: string; ciphertext: string; iv: string
      type: string; onetime?: boolean; ttlSeconds?: number
    }) => {
      // Rate limit: 10 messages per second per socket
      msgCount++
      if (msgCount > MAX_MSGS_PER_SEC) {
        socket.emit('error', { message: 'Sending too fast. Slow down.' })
        return
      }

      // Input validation
      if (!roomId || !ciphertext || !iv) return
      if (typeof ciphertext !== 'string' || ciphertext.length > MAX_CIPHERTEXT_BYTES) {
        socket.emit('error', { message: 'Message too large (max 512KB)' })
        return
      }
      if (!/^[0-9a-f]{24}$/i.test(iv)) {
        socket.emit('error', { message: 'Invalid IV format' })
        return
      }
      const validTypes = ['TEXT', 'SECRET', 'ENV', 'FILE']
      if (!validTypes.includes(type)) return

      // Check membership
      const room = await prisma.room.findUnique({ where: { id: roomId }, include: { members: true } })
      if (!room || !room.members.some((m: any) => m.userId === socket.userId)) return

      // Check room message limit
      const msgCount2 = await prisma.message.count({ where: { roomId } })
      if (msgCount2 >= MAX_MSGS_PER_ROOM) {
        socket.emit('error', { message: 'Room message limit reached (1000 max)' })
        return
      }

      const ttlExpiresAt = ttlSeconds ? new Date(Date.now() + ttlSeconds * 1000) : null
      const message = await prisma.message.create({
        data: {
          roomId, senderId: socket.userId!, type: type as any,
          ciphertext, iv,
          onetime: onetime || false,
          ttlSeconds: ttlSeconds || null,
          ttlExpiresAt,
        },
        include: { sender: { select: { id: true, displayName: true, avatarInitials: true } } },
      })
      io.to(roomId).emit('new_message', message)

      if (ttlSeconds && !onetime) {
        setTimeout(async () => {
          await prisma.message.updateMany({ where: { id: message.id, viewedAt: null }, data: { viewedAt: new Date() } })
          io.to(roomId).emit('message_destroyed', { messageId: message.id })
        }, ttlSeconds * 1000)
      }
    })

    socket.on('mark_viewed', async ({ messageId, roomId }: { messageId: string; roomId: string }) => {
      if (!messageId || !roomId) return
      const msg = await prisma.message.findUnique({ where: { id: messageId } })
      if (!msg || !msg.onetime || msg.viewedAt) return
      await prisma.message.update({ where: { id: messageId }, data: { viewedAt: new Date() } })
      setTimeout(async () => {
        await prisma.message.delete({ where: { id: messageId } }).catch(() => {})
        io.to(roomId).emit('message_destroyed', { messageId })
      }, 5000)
    })

    socket.on('typing', ({ roomId, isTyping }: { roomId: string; isTyping: boolean }) => {
      if (!roomId || typeof isTyping !== 'boolean') return
      socket.to(roomId).emit('peer_typing', { userId: socket.userId, isTyping, displayName: socket.displayName })
    })

    socket.on('destroy_room', async ({ roomId }: { roomId: string }) => {
      if (!roomId) return
      const member = await prisma.roomMember.findFirst({ where: { roomId, userId: socket.userId, role: 'OWNER' } })
      if (!member) return socket.emit('error', { message: 'Not owner' })
      await prisma.message.deleteMany({ where: { roomId } })
      await prisma.room.update({ where: { id: roomId }, data: { destroyedAt: new Date(), status: 'EXPIRED' } })
      io.to(roomId).emit('room_destroyed', { destroyedBy: socket.displayName })
    })
  })
}
