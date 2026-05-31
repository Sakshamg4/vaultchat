import 'dotenv/config'
import express from 'express'
import { createServer } from 'http'
import { Server } from 'socket.io'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import authRouter from './routes/auth'
import roomsRouter from './routes/rooms'
import filesRouter from './routes/files'
import usersRouter from './routes/users'
import { setupSocket } from './socket'
import { startTtlCron } from './lib/ttlCron'

const app = express()
const httpServer = createServer(app)
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000'

const io = new Server(httpServer, {
  cors: { origin: CLIENT_URL, methods: ['GET', 'POST'], credentials: true },
  maxHttpBufferSize: 1e6, // 1MB max socket message
})

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      connectSrc: ["'self'", CLIENT_URL, 'wss:', 'ws:'],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    },
  },
  hsts: { maxAge: 31536000, includeSubDomains: true },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
}))

app.use(cors({
  origin: CLIENT_URL,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))

app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

app.use('/api/auth', authRouter)
app.use('/api/rooms', roomsRouter)
app.use('/api/files', filesRouter)
app.use('/api/users', usersRouter)
app.get('/api/health', (_, res) => res.json({ ok: true, time: new Date().toISOString() }))

// Global error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('[error]', err.message)
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' })
})

setupSocket(io)
startTtlCron()

const PORT = process.env.PORT || 4000
httpServer.listen(PORT, () => console.log(`[api] http://localhost:${PORT}`))
