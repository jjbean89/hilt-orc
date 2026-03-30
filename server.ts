import { createServer } from 'http'
import { parse } from 'url'
import next from 'next'
import { Server as SocketIOServer } from 'socket.io'
import { initializeSocketHandlers } from './src/lib/socket-handler'
import { AgentManager } from './src/lib/agent-manager'
import type { ServerToClientEvents, ClientToServerEvents } from './src/lib/types'

const dev = process.env.NODE_ENV !== 'production'
const hostname = process.env.HOSTNAME || 'localhost'
const port = parseInt(process.env.PORT || '3000', 10)

// Track if we're already shutting down to prevent multiple shutdown attempts
let isShuttingDown = false

// Create Next.js app
const app = next({ dev, hostname, port })
const handle = app.getRequestHandler()

app.prepare().then(() => {
  // Create HTTP server
  const httpServer = createServer(async (req, res) => {
    try {
      const parsedUrl = parse(req.url!, true)
      await handle(req, res, parsedUrl)
    } catch (err) {
      console.error('Error occurred handling', req.url, err)
      res.statusCode = 500
      res.end('internal server error')
    }
  })

  // Create Socket.IO server
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: {
      origin: dev ? ['http://localhost:3000', 'http://127.0.0.1:3000'] : false,
      methods: ['GET', 'POST'],
    },
    transports: ['websocket', 'polling'],
  })

  // Initialize Socket.IO handlers
  initializeSocketHandlers(io)

  // Make io available to API routes via global
  ;(global as any).io = io

  // Start server
  httpServer.listen(port, () => {
    console.log(`> Ready on http://${hostname}:${port}`)
    console.log(`> Socket.IO server initialized`)
  })

  // Graceful shutdown function
  const gracefulShutdown = async (signal: string) => {
    if (isShuttingDown) {
      console.log('Shutdown already in progress...')
      return
    }
    isShuttingDown = true

    console.log(`\n${signal} received: shutting down gracefully...`)

    // Stop all agents first
    try {
      const manager = AgentManager.getInstance()
      const agents = manager.getAllAgentStates()
      console.log(`Stopping ${agents.length} agent(s)...`)

      await Promise.all(
        agents.map(agent =>
          manager.stopAgent(agent.agentId).catch(err =>
            console.error(`Error stopping agent ${agent.agentId}:`, err)
          )
        )
      )
      console.log('All agents stopped')
    } catch (err) {
      // AgentManager may not be initialized
      console.log('No agents to stop')
    }

    // Close socket.io
    io.close()

    // Close HTTP server
    httpServer.close(() => {
      console.log('HTTP server closed')
      process.exit(0)
    })

    // Force exit after 5 seconds if graceful shutdown fails
    setTimeout(() => {
      console.error('Forced shutdown after timeout')
      process.exit(1)
    }, 5000)
  }

  // Handle shutdown signals
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'))
  process.on('SIGINT', () => gracefulShutdown('SIGINT'))
})
