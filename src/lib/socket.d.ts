import type { Server as SocketIOServer } from 'socket.io'
import type { ServerToClientEvents, ClientToServerEvents } from './types'

declare global {
  var io: SocketIOServer<ClientToServerEvents, ServerToClientEvents> | undefined
}

export {}
