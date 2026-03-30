// Agent state
export interface AgentState {
  id: number
  sandboxId: string | null
  status: 'idle' | 'starting' | 'initializing' | 'claiming' | 'working' | 'completing' | 'completed' | 'stopping' | 'error'
  currentTask: string | null
  pid: number | null
  startedAt: Date | null
  error: string | null
}

// ===========================================
// NEW TASK SYSTEM TYPES
// ===========================================

// Task status lifecycle
export type TaskStatus = 'draft' | 'pending' | 'claimed' | 'in_progress' | 'done' | 'failed'

// Task mode
export type TaskMode = 'quick' | 'interactive'

// Task complexity
export type TaskComplexity = 'low' | 'medium' | 'high'

// New Task interface (SQLite-based)
export interface TaskRecord {
  id: string
  title: string
  original_prompt: string
  refined_prompt: string | null
  status: TaskStatus
  priority: number  // 1-100, higher = more urgent
  mode: TaskMode
  claimed_by: number | null
  claimed_at: string | null
  created_at: string
  updated_at: string
  completed_at: string | null
  estimated_complexity: TaskComplexity | null
  files_touched: string | null  // JSON array
  error: string | null
  retry_count: number
}

// Task with parsed fields for frontend
export interface TaskItem {
  id: string
  title: string
  originalPrompt: string
  refinedPrompt: string | null
  status: TaskStatus
  priority: number
  mode: TaskMode
  claimedBy: number | null
  claimedAt: Date | null
  createdAt: Date
  updatedAt: Date
  completedAt: Date | null
  estimatedComplexity: TaskComplexity | null
  filesTouched: string[]
  error: string | null
  retryCount: number
}

// Task dependency
export interface TaskDependency {
  taskId: string
  dependsOnTaskId: string
  createdAt: string
}

// Clarification message
export interface ClarificationMessage {
  id: string
  taskId: string
  role: 'system' | 'user' | 'assistant'
  content: string
  createdAt: string
}

// Task requirement
export interface TaskRequirement {
  id: string
  taskId: string
  requirement: string
  isCompleted: boolean
  createdAt: string
}

// Agent assignment
export interface AgentAssignment {
  id: string
  taskId: string
  agentId: number
  assignedAt: string
  releasedAt: string | null
  releaseReason: 'completed' | 'failed' | 'timeout' | 'manual' | null
}

// Queue state
export interface QueueState {
  pending: number
  blocked: number
  inProgress: number
  completed: number
  failed: number
  nextAvailable: TaskItem[]
}

// Conflict info
export interface ConflictInfo {
  taskId: string
  agentId: number | null
  files: string[]
}

// ===========================================
// UI TYPES
// ===========================================

// Sidebar panel types
export type SidebarPanel =
  | 'tasks'
  | 'activity'
  | 'agents'
  | 'tests'
  | 'analytics'
  | 'project'
  | 'settings'
  | 'profile'
  | null

// Tab types
export interface Tab {
  id: string
  type: 'home' | 'repo'
  title: string
  repoId?: string
}

// Vertical tab types
export interface VerticalTab {
  id: string
  type: 'task' | 'agent'
  itemId: string
  title: string
}

// Repository
export interface Repository {
  id: string
  name: string
  full_name: string
  description: string
  connected: boolean
}

// ===========================================
// SOCKET EVENTS
// ===========================================

// Socket events - Server to Client
export interface ServerToClientEvents {
  // Agent events
  'agent:output': (agentId: number, data: string) => void
  'agent:state': (state: AgentState) => void
  'agents:list': (agents: AgentState[]) => void

  // Task events
  'tasks:list': (tasks: TaskItem[]) => void
  'task:created': (task: TaskItem) => void
  'task:updated': (task: TaskItem) => void
  'task:deleted': (task: TaskItem) => void
  'task:started': (data: { taskId: string, agentId: number, task: TaskItem | null }) => void
  'task:completed': (data: { taskId: string, agentId: number, task: TaskItem | null }) => void
  'task:failed': (data: { taskId: string, agentId: number, task: TaskItem | null, error: string }) => void
  'task:details': (data: { task: TaskItem, dependencies: any[], dependents: any[], requirements: TaskRequirement[], clarifications: ClarificationMessage[] }) => void
  'task:error': (data: { taskId: string, error: string }) => void

  // Clarification events
  'clarification:message': (taskId: string, message: ClarificationMessage) => void
  'clarification:complete': (taskId: string, requirements: string[]) => void

  // Queue events
  'queue:state': (state: QueueState) => void
  'queue:updated': (state: QueueState) => void

  // Error
  'error': (message: string) => void
}

// Socket events - Client to Server
export interface ClientToServerEvents {
  'agent:subscribe': (agentId: number) => void
  'agent:unsubscribe': (agentId: number) => void
  'agent:input': (agentId: number, data: string) => void
  'agents:requestList': () => void
  'tasks:requestList': () => void
  'tasks:subscribe': () => void
  'tasks:unsubscribe': () => void
  'task:requestDetails': (taskId: string) => void
  'queue:requestState': () => void
  'clarification:send': (taskId: string, message: string) => void
}

// ===========================================
// API TYPES
// ===========================================

// API request/response types
export interface StartAgentsRequest {
  count: number
}

// Task requests
export interface CreateTaskItemRequest {
  prompt: string
  mode: TaskMode
  priority?: number
}

export interface UpdateTaskItemRequest {
  title?: string
  refinedPrompt?: string
  priority?: number
  status?: TaskStatus
  filesTouched?: string[]
  estimatedComplexity?: TaskComplexity
}

export interface AddDependencyRequest {
  dependsOn: string  // task ID
}

export interface ClarifyRequest {
  message?: string  // Empty to start, message to respond
}

export interface ClarifyResponse {
  message: string
  questions?: string[]
  suggestedRequirements?: string[]
  isComplete: boolean
}

export interface FinalizeTaskRequest {
  requirements: string[]
}

export interface AssignTaskRequest {
  taskId: string
  agentId: number
}

// Config
export interface AppConfig {
  repo: string
  token: string
  anthropicApiKey: string
  staleThresholdMs: number
}
