function bufToHex(buf: ArrayBuffer | Uint8Array): string {
  const arr = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('')
}
function hexToBuf(hex: string): ArrayBuffer {
  const b = new Uint8Array(hex.length / 2)
  for (let i = 0; i < b.length; i++) b[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  return b.buffer as ArrayBuffer
}

export interface KeyPair { publicKeyHex: string; privateKey: CryptoKey; publicKey: CryptoKey }

export async function generateKeyPair(): Promise<KeyPair> {
  const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey'])
  const raw = await crypto.subtle.exportKey('raw', kp.publicKey)
  return { publicKeyHex: bufToHex(raw), privateKey: kp.privateKey, publicKey: kp.publicKey }
}

export async function deriveSessionKey(myPrivateKey: CryptoKey, peerPublicKeyHex: string): Promise<CryptoKey> {
  const peerKey = await crypto.subtle.importKey('raw', hexToBuf(peerPublicKeyHex), { name: 'ECDH', namedCurve: 'P-256' }, true, [])
  return crypto.subtle.deriveKey({ name: 'ECDH', public: peerKey }, myPrivateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}

export async function encrypt(sessionKey: CryptoKey, plaintext: string): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sessionKey, new TextEncoder().encode(plaintext))
  return { ciphertext: bufToHex(ct), iv: bufToHex(iv) }
}

export async function decrypt(sessionKey: CryptoKey, ciphertext: string, iv: string): Promise<string> {
  const dec = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexToBuf(iv) }, sessionKey, hexToBuf(ciphertext))
  return new TextDecoder().decode(dec)
}

export async function encryptFile(sessionKey: CryptoKey, data: ArrayBuffer): Promise<{ encrypted: ArrayBuffer; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, sessionKey, data)
  return { encrypted, iv: bufToHex(iv) }
}

export async function decryptFile(sessionKey: CryptoKey, data: ArrayBuffer, iv: string): Promise<ArrayBuffer> {
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: hexToBuf(iv) }, sessionKey, data)
}

export function parseEnvFile(text: string): Array<{ key: string; value: string }> {
  return text.split('\n')
    .map(l => l.trim())
    .filter(l => l && !l.startsWith('#') && l.includes('='))
    .map(l => {
      const idx = l.indexOf('=')
      const key = l.slice(0, idx).trim()
      let value = l.slice(idx + 1).trim()
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
        value = value.slice(1, -1)
      return { key, value }
    })
    .filter(({ key }) => key.length > 0)
}

export function isLikelySecret(text: string): boolean {
  return /[A-Z_]{3,}=/.test(text) || /SECRET|TOKEN|PASSWORD|API_KEY|PRIVATE|WEBHOOK|DB_URL/.test(text)
}

// Derive a shared fingerprint from two public keys
// Both users with the same two keys will get the identical fingerprint
// Used to verify no MITM substitution happened
export async function deriveFingerprint(myKeyHex: string, peerKeyHex: string): Promise<string> {
  const sorted = [myKeyHex, peerKeyHex].sort().join('')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sorted))
  const hex = bufToHex(hash).slice(0, 16).toUpperCase()
  // Format as groups: A4F2 B9C1 3E7D 221A
  return hex.match(/.{4}/g)!.join(' ')
}
