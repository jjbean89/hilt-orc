'use client'

import { useEffect, useRef, useCallback } from 'react'
import { io, Socket } from 'socket.io-client'
import { useAppStore } from '@/stores/app-store'
import type { ServerToClientEvents, ClientToServerEvents } from '@/lib/types'

type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>

// Singleton socket instance and listener tracking
let socketInstance: TypedClientSocket | null = null
let listenersAttached = false

/**
 * Initialize the socket and attach global event listeners (called once)
 */
function initializeSocket(): TypedClientSocket {
  if (socketInstance) return socketInstance

  console.log('[useSocket] Creating new socket connection')
  socketInstance = io({
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    reconnectionAttempts: 10
  })

  return socketInstance
}

/**
 * Attach global event listeners (only once per app lifecycle)
 */
function attachGlobalListeners(socket: TypedClientSocket) {
  if (listenersAttached) return
  listenersAttached = true

  socket.on('connect', () => {
    console.log('[useSocket] Connected to server')
    useAppStore.getState().setConnected(true)
    socket.emit('agents:requestList')
    socket.emit('tasks:subscribe')
  })

  socket.on('disconnect', () => {
    console.log('[useSocket] Disconnected from server')
    useAppStore.getState().setConnected(false)
  })

  socket.on('connect_error', (error: Error) => {
    console.error('[useSocket] Connection error:', error)
    useAppStore.getState().setConnected(false)
  })

  socket.on('agents:list', (agents: any[]) => {
    console.log('[useSocket] Received agents list:', agents.length)
    const mappedAgents = agents.map(a => ({
      id: a.agentId,
      sandboxId: a.sandboxId,
      status: a.status,
      currentTask: a.currentTask,
      pid: null,
      startedAt: a.lastUpdate ? new Date(a.lastUpdate) : null,
      error: a.error
    }))
    useAppStore.getState().setAgents(mappedAgents)
  })

  socket.on('agent:state', (state: any) => {
    console.log('[useSocket] Agent state update:', state.agentId, state.status)
    useAppStore.getState().updateAgent({
      id: state.agentId,
      sandboxId: state.sandboxId,
      status: state.status,
      currentTask: state.currentTask,
      pid: null,
      startedAt: state.lastUpdate ? new Date(state.lastUpdate) : null,
      error: state.error
    })
  })

  socket.on('agent:output', (agentId: number, data: string) => {
    console.log(`[useSocket] Received output for agent ${agentId}: ${data.length} chars`)
    useAppStore.getState().appendTerminalOutput(agentId, data)
  })

  // Task system events
  socket.on('tasks:list', (tasks: any[]) => {
    console.log('[useSocket] Received task items:', tasks.length)
    useAppStore.getState().setTaskItems(tasks)
  })

  socket.on('task:created', (task: any) => {
    console.log('[useSocket] Task created:', task.id)
    useAppStore.getState().addTaskItem(task)
  })

  socket.on('task:updated', (task: any) => {
    console.log('[useSocket] Task updated:', task.id)
    useAppStore.getState().updateTaskItem(task)
  })

  socket.on('task:deleted', (task: any) => {
    console.log('[useSocket] Task deleted:', task.id)
    useAppStore.getState().removeTaskItem(task.id)
  })

  socket.on('task:started', ({ taskId, agentId, task }: any) => {
    console.log('[useSocket] Task started:', taskId, 'by agent', agentId)
    if (task) useAppStore.getState().updateTaskItem(task)
  })

  socket.on('task:completed', ({ taskId, agentId, task }: any) => {
    console.log('[useSocket] Task completed:', taskId, 'by agent', agentId)
    if (task) useAppStore.getState().updateTaskItem(task)
  })

  socket.on('task:failed', ({ taskId, agentId, task, error }: any) => {
    console.log('[useSocket] Task failed:', taskId, 'by agent', agentId, 'error:', error)
    if (task) useAppStore.getState().updateTaskItem(task)
  })

  socket.on('queue:state', (state: any) => {
    console.log('[useSocket] Queue state:', state)
    useAppStore.getState().setQueueState(state)
  })

  socket.on('queue:updated', (state: any) => {
    console.log('[useSocket] Queue updated:', state)
    useAppStore.getState().setQueueState(state)
  })

  // If already connected when attaching, trigger initial state
  if (socket.connected) {
    useAppStore.getState().setConnected(true)
    socket.emit('agents:requestList')
    socket.emit('tasks:subscribe')
  }
}

/**
 * React hook to manage Socket.IO connection and event handling
 * Uses singleton pattern - listeners are attached only once globally
 */
export function useSocket() {
  const socketRef = useRef<TypedClientSocket | null>(null)

  // Initialize socket and attach listeners on first hook usage
  useEffect(() => {
    const socket = initializeSocket()
    socketRef.current = socket
    attachGlobalListeners(socket)
  }, [])

  // Subscribe to a specific agent's output stream
  const subscribeToAgent = useCallback((agentId: number) => {
    if (!socketRef.current) {
      console.warn('[useSocket] Cannot subscribe: socket not connected')
      return
    }
    console.log('[useSocket] Subscribing to agent:', agentId)
    socketRef.current.emit('agent:subscribe', agentId)
  }, [])

  // Unsubscribe from an agent's output stream
  const unsubscribeFromAgent = useCallback((agentId: number) => {
    if (!socketRef.current) {
      console.warn('[useSocket] Cannot unsubscribe: socket not connected')
      return
    }
    socketRef.current.emit('agent:unsubscribe', agentId)
  }, [])

  // Send input to a running agent
  const sendAgentInput = useCallback((agentId: number, data: string) => {
    if (!socketRef.current) {
      console.warn('[useSocket] Cannot send input: socket not connected')
      return
    }
    socketRef.current.emit('agent:input', agentId, data)
  }, [])

  // Request list of all agents
  const requestAgentList = useCallback(() => {
    if (!socketRef.current) {
      console.warn('[useSocket] Cannot request agent list: socket not connected')
      return
    }
    socketRef.current.emit('agents:requestList')
  }, [])

  // Subscribe to task updates
  const subscribeToTasks = useCallback(() => {
    if (!socketRef.current) {
      console.warn('[useSocket] Cannot subscribe to tasks: socket not connected')
      return
    }
    socketRef.current.emit('tasks:subscribe')
  }, [])

  // Unsubscribe from task updates
  const unsubscribeFromTasks = useCallback(() => {
    if (!socketRef.current) {
      console.warn('[useSocket] Cannot unsubscribe from tasks: socket not connected')
      return
    }
    socketRef.current.emit('tasks:unsubscribe')
  }, [])

  // Request task details
  const requestTaskDetails = useCallback((taskId: string) => {
    if (!socketRef.current) {
      console.warn('[useSocket] Cannot request task details: socket not connected')
      return
    }
    socketRef.current.emit('task:requestDetails', taskId)
  }, [])

  // Request queue state
  const requestQueueState = useCallback(() => {
    if (!socketRef.current) {
      console.warn('[useSocket] Cannot request queue state: socket not connected')
      return
    }
    socketRef.current.emit('queue:requestState')
  }, [])

  return {
    subscribeToAgent,
    unsubscribeFromAgent,
    sendAgentInput,
    requestAgentList,
    subscribeToTasks,
    unsubscribeFromTasks,
    requestTaskDetails,
    requestQueueState
  }
}
