# VaultChat — E2E Encrypted Developer Chat

Full-stack monorepo. Share `.env` files, API keys, and secrets securely with teammates.

## Stack
- **Frontend**: Next.js 14 + TypeScript + Tailwind v3 + Zustand + Socket.io-client
- **Backend**: Node.js + Express + Socket.io + Prisma + PostgreSQL
- **Crypto**: Web Crypto API — ECDH-P256 key exchange + AES-256-GCM encryption
- **PWA**: Installable on iOS/Android

## Quick Start

### 1. Prerequisites
- Node.js 18+
- PostgreSQL running locally (or use Railway/Supabase)

### 2. Backend setup
```bash
cd apps/api
cp .env.example .env
# Edit .env — set DATABASE_URL and JWT_SECRET

npm install
npx prisma generate
npx prisma db push        # creates tables
npm run dev               # runs on http://localhost:4000
```

### 3. Frontend setup
```bash
cd apps/web
cp .env.local.example .env.local
# NEXT_PUBLIC_API_URL=http://localhost:4000

npm install
npm run dev               # runs on http://localhost:3000
```

### 4. Test it
1. Open http://localhost:3000 in two browser tabs (or two devices)
2. Register two accounts
3. Tab 1: Create a room → get 6-digit code
4. Tab 2: Enter the code → join room
5. Both tabs: key exchange happens automatically (ECDH-P256)
6. Chat! Messages are AES-256-GCM encrypted, server sees only ciphertext

## How E2E Encryption Works
```
User A browser          Server          User B browser
     |                    |                    |
     |-- ECDH pub key --> |                    |
     |                    |-- pub key -------> |
     |                    | <-- ECDH pub key --|
     | <-- peer pub key --|                    |
     |                    |                    |
  derive AES-256-GCM      |          derive AES-256-GCM
  session key (client)    |          session key (client)
     |                    |                    |
  encrypt msg             |                    |
     |-- ciphertext ----> | -- ciphertext ---> |
     |                    |              decrypt msg
     |                    |                    |
     Server NEVER sees plaintext — only ciphertext blobs
```

## Environment Variables

### apps/api/.env
```
DATABASE_URL="postgresql://user:pass@localhost:5432/vaultchat"
JWT_SECRET="your-32-char-random-secret-here"
PORT=4000
CLIENT_URL="http://localhost:3000"
```

### apps/web/.env.local
```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## Deploy
- **Frontend**: Vercel — `cd apps/web && vercel`
- **Backend**: Railway — connect repo, set env vars, auto-deploys
- **Database**: Railway PostgreSQL or Supabase free tier
