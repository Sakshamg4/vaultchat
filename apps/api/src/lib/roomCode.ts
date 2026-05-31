const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

// 8 chars = 32^8 = ~1 trillion combinations
export function generateRoomCode(): string {
  return Array.from({ length: 8 }, () => CHARS[Math.floor(Math.random() * CHARS.length)]).join('')
}
