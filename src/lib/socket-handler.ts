import { Server as SocketIOServer, Socket } from 'socket.io'
import { AgentManager } from './agent-manager'
import { taskQueue } from './services/task-queue'
import { taskDb, listTasks } from './services/task-db'
import type { TaskItem } from './types'

// Use untyped sockets to avoid conflicts between agent-manager types and our types
export type TypedSocket = Socket<any, any>
export type TypedServer = SocketIOServer<any, any>

// Use globalThis to share across module boundaries (Next.js bundles may create multiple instances)
declare global {
  var __socketIo: TypedServer | undefined
  var __socketListenersAttached: boolean | undefined
}

// Getters/setters for the global state
function getIoInstance(): TypedServer | null {
  return globalThis.__socketIo || null
}

function setIoInstance(io: TypedServer): void {
  globalThis.__socketIo = io
}

function isListenersAttached(): boolean {
  return globalThis.__socketListenersAttached || false
}

function setListenersAttached(value: boolean): void {
  globalThis.__socketListenersAttached = value
}

/**
 * Register the AgentManager with Socket.IO
 * Called when the manager is created to ensure events are captured
 */
export function registerAgentManager(manager: AgentManager) {
  const io = getIoInstance()
  if (!io) {
    console.log('[Socket.IO] Cannot register manager - io not initialized yet')
    return
  }
  if (isListenersAttached()) {
    console.log('[Socket.IO] Manager already registered')
    return
  }

  console.log('[Socket.IO] Registering AgentManager with Socket.IO')

  // Broadcast agent output to ALL clients
  manager.on('output', (agentId: number, data: string) => {
    console.log(`[Socket.IO] Broadcasting output for agent ${agentId}: ${data.length} chars`)
    io.emit('agent:output', agentId, data)
  })

  // Broadcast agent state changes to ALL clients
  manager.on('stateChange', (state: any) => {
    console.log(`[Socket.IO] Broadcasting state change for agent ${state.agentId}: ${state.status}`)
    io.emit('agent:state', state)
  })

  // Broadcast task events to ALL clients
  manager.on('taskStart', ({ taskId, agentId }: { taskId: string, agentId: number }) => {
    console.log(`[Socket.IO] Broadcasting task start: ${taskId} by agent ${agentId}`)
    const task = taskDb.getTask(taskId)
    io.emit('task:started', { taskId, agentId, task })
    io.emit('queue:updated', taskQueue.getQueueState())
  })

  manager.on('taskComplete', ({ taskId, agentId }: { taskId: string, agentId: number }) => {
    console.log(`[Socket.IO] Broadcasting task complete: ${taskId} by agent ${agentId}`)
    const task = taskDb.getTask(taskId)
    io.emit('task:completed', { taskId, agentId, task })
    io.emit('queue:updated', taskQueue.getQueueState())
  })

  manager.on('taskFail', ({ taskId, agentId, error }: { taskId: string, agentId: number, error: string }) => {
    console.log(`[Socket.IO] Broadcasting task fail: ${taskId} by agent ${agentId}`)
    const task = taskDb.getTask(taskId)
    io.emit('task:failed', { taskId, agentId, task, error })
    io.emit('queue:updated', taskQueue.getQueueState())
  })

  setListenersAttached(true)
  console.log('[Socket.IO] AgentManager listeners attached')
}

// Function to safely get the manager
const getManager = (): AgentManager | null => {
  try {
    // Check if instance exists before trying to get it
    if (!AgentManager.hasInstance()) {
      return null
    }
    return AgentManager.getInstance()
  } catch (error) {
    console.error('[Socket.IO] Error getting manager:', error)
    return null
  }
}

// Set up listeners when manager becomes available (fallback)
const setupManagerListeners = () => {
  if (isListenersAttached()) return

  const manager = getManager()
  if (!manager) return

  registerAgentManager(manager)
}

/**
 * Initialize Socket.IO event handlers
 * Sets up real-time communication between server and clients
 */
export function initializeSocketHandlers(io: TypedServer) {
  console.log('[Socket.IO] Initializing handlers')

  // Store io reference for registerAgentManager (using globalThis to share across modules)
  setIoInstance(io)

  io.on('connection', (socket: TypedSocket) => {
    console.log(`[Socket.IO] Client connected: ${socket.id}`)

    // Try to attach listeners on each connection
    setupManagerListeners()

    // ========================================================================
    // Agent Subscriptions
    // ========================================================================

    /**
     * Subscribe to a specific agent's output stream
     * Client will join a room for this agent and receive real-time output
     */
    socket.on('agent:subscribe', (agentId: number) => {
      const room = `agent:${agentId}`
      socket.join(room)
      console.log(`[Socket.IO] Client ${socket.id} subscribed to ${room}`)

      // Send initial state if manager is available
      const manager = getManager()
      if (manager) {
        const state = manager.getAgentState(agentId)
        if (state) {
          console.log(`[Socket.IO] Sending state for agent ${agentId}: ${state.status}`)
          socket.emit('agent:state', state)
        }

        // Send buffered output as a single batch
        const output = manager.getAgentOutput(agentId)
        if (output.length > 0) {
          const fullOutput = output.join('')
          console.log(`[Socket.IO] Sending ${output.length} buffered lines for agent ${agentId}`)
          socket.emit('agent:output', agentId, fullOutput)
        }
      } else {
        console.log(`[Socket.IO] No manager available for subscribe to agent ${agentId}`)
      }
    })

    /**
     * Unsubscribe from an agent's output stream
     */
    socket.on('agent:unsubscribe', (agentId: number) => {
      const room = `agent:${agentId}`
      socket.leave(room)
      console.log(`[Socket.IO] Client ${socket.id} unsubscribed from ${room}`)
    })

    /**
     * Send input to a running agent
     */
    socket.on('agent:input', async (agentId: number, data: string) => {
      const manager = getManager()
      if (!manager) {
        socket.emit('error', 'Agent manager not initialized')
        return
      }

      try {
        await manager.sendInput(agentId, data)
      } catch (error) {
        console.error(`[Socket.IO] Error sending input to agent ${agentId}:`, error)
        socket.emit('error', `Failed to send input to agent ${agentId}`)
      }
    })

    // ========================================================================
    // Agent List
    // ========================================================================

    /**
     * Request list of all agents and their current states
     */
    socket.on('agents:requestList', () => {
      // Try to setup listeners if not done yet
      setupManagerListeners()

      const manager = getManager()
      if (!manager) {
        console.log('[Socket.IO] agents:requestList - no manager yet')
        socket.emit('agents:list', [])
        return
      }

      const states = manager.getAllAgentStates()
      console.log(`[Socket.IO] agents:requestList - returning ${states.length} agents`)
      socket.emit('agents:list', states)
    })

    // ========================================================================
    // Task Queue
    // ========================================================================

    /**
     * Request list of all tasks
     */
    socket.on('tasks:requestList', () => {
      try {
        const tasks = listTasks({ limit: 100 })
        console.log(`[Socket.IO] tasks:requestList - returning ${tasks.length} tasks`)
        socket.emit('tasks:list', tasks)
      } catch (error) {
        console.error('[Socket.IO] Error fetching tasks:', error)
        socket.emit('tasks:list', [])
      }
    })

    /**
     * Request queue state
     */
    socket.on('queue:requestState', () => {
      try {
        const state = taskQueue.getQueueState()
        console.log(`[Socket.IO] queue:requestState - pending: ${state.pending}, inProgress: ${state.inProgress}`)
        socket.emit('queue:state', state)
      } catch (error) {
        console.error('[Socket.IO] Error fetching queue state:', error)
        socket.emit('queue:state', { pending: 0, blocked: 0, inProgress: 0, completed: 0, failed: 0, nextAvailable: [] })
      }
    })

    /**
     * Subscribe to task updates
     */
    socket.on('tasks:subscribe', () => {
      socket.join('tasks')
      console.log(`[Socket.IO] Client ${socket.id} subscribed to tasks`)
      // Send initial data
      try {
        const tasks = listTasks({ limit: 100 })
        const state = taskQueue.getQueueState()
        socket.emit('tasks:list', tasks)
        socket.emit('queue:state', state)
      } catch (error) {
        console.error('[Socket.IO] Error sending initial task data:', error)
      }
    })

    /**
     * Unsubscribe from task updates
     */
    socket.on('tasks:unsubscribe', () => {
      socket.leave('tasks')
      console.log(`[Socket.IO] Client ${socket.id} unsubscribed from tasks`)
    })

    /**
     * Request single task details
     */
    socket.on('task:requestDetails', (taskId: string) => {
      try {
        const task = taskDb.getTask(taskId)
        if (task) {
          const dependencies = taskDb.getTaskDependencies(taskId)
          const dependents = taskDb.getTaskDependents(taskId)
          const requirements = taskDb.getRequirements(taskId)
          const clarifications = taskDb.getClarificationMessages(taskId)
          socket.emit('task:details', { task, dependencies, dependents, requirements, clarifications })
        } else {
          socket.emit('task:error', { taskId, error: 'Task not found' })
        }
      } catch (error) {
        console.error('[Socket.IO] Error fetching task details:', error)
        socket.emit('task:error', { taskId, error: 'Failed to fetch task details' })
      }
    })

    // ========================================================================
    // Disconnection
    // ========================================================================

    socket.on('disconnect', () => {
      console.log(`[Socket.IO] Client disconnected: ${socket.id}`)
    })
  })

  // Try to set up listeners immediately
  setupManagerListeners()

  // Also check periodically in case manager is initialized later
  const checkInterval = setInterval(() => {
    if (!isListenersAttached()) {
      setupManagerListeners()
    } else {
      clearInterval(checkInterval)
    }
  }, 1000)

  // Clean up interval after 60 seconds
  setTimeout(() => clearInterval(checkInterval), 60000)

  return io
}

/**
 * Broadcast task-related updates to all subscribed clients
 * Call this from API routes when tasks are created/updated/deleted
 */
export function broadcastTaskUpdate(event: 'created' | 'updated' | 'deleted', task: TaskItem) {
  const io = getIoInstance()
  if (!io) return

  console.log(`[Socket.IO] Broadcasting task ${event}: ${task.id}`)
  io.to('tasks').emit(`task:${event}`, task)
  io.to('tasks').emit('queue:updated', taskQueue.getQueueState())
}

/**
 * Broadcast queue state update
 * Call this when queue state changes
 */
export function broadcastQueueUpdate() {
  const io = getIoInstance()
  if (!io) return

  const state = taskQueue.getQueueState()
  console.log(`[Socket.IO] Broadcasting queue update: pending=${state.pending}, inProgress=${state.inProgress}`)
  io.to('tasks').emit('queue:updated', state)
}

/**
 * Trigger idle agents to check for new tasks
 * Call this when new tasks are added to the queue
 */
export function triggerAgentTaskCheck() {
  const manager = getManager()
  if (manager) {
    manager.triggerTaskCheck()
  }
}
