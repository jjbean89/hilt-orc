import { v4 as uuidv4 } from 'uuid'
import { getDb, transaction } from '../db/client'
import { initializeSchema } from '../db/schema'
import type {
  TaskRecord,
  TaskItem,
  TaskStatus,
  TaskMode,
  TaskComplexity,
  TaskDependency,
  ClarificationMessage,
  TaskRequirement,
  AgentAssignment
} from '../types'

// Initialize schema on first import
let initialized = false
function ensureInitialized() {
  if (!initialized) {
    initializeSchema()
    initialized = true
  }
}

/**
 * Convert database record to TaskItem for frontend
 */
function recordToItem(record: TaskRecord): TaskItem {
  return {
    id: record.id,
    title: record.title,
    originalPrompt: record.original_prompt,
    refinedPrompt: record.refined_prompt,
    status: record.status,
    priority: record.priority,
    mode: record.mode,
    claimedBy: record.claimed_by,
    claimedAt: record.claimed_at ? new Date(record.claimed_at) : null,
    createdAt: new Date(record.created_at),
    updatedAt: new Date(record.updated_at),
    completedAt: record.completed_at ? new Date(record.completed_at) : null,
    estimatedComplexity: record.estimated_complexity,
    filesTouched: record.files_touched ? JSON.parse(record.files_touched) : [],
    error: record.error,
    retryCount: record.retry_count
  }
}

/**
 * Generate a title from the prompt
 */
function generateTitle(prompt: string): string {
  // Take first 60 chars, break at word boundary
  const maxLen = 60
  if (prompt.length <= maxLen) return prompt
  const truncated = prompt.slice(0, maxLen)
  const lastSpace = truncated.lastIndexOf(' ')
  return lastSpace > 20 ? truncated.slice(0, lastSpace) + '...' : truncated + '...'
}

// ===========================================
// TASK CRUD OPERATIONS
// ===========================================

export interface CreateTaskOptions {
  prompt: string
  mode?: TaskMode
  priority?: number
  title?: string
}

export interface ListTasksOptions {
  status?: TaskStatus | TaskStatus[]
  claimedBy?: number
  orderBy?: 'priority' | 'created_at' | 'updated_at'
  order?: 'ASC' | 'DESC'
  limit?: number
}

export interface UpdateTaskOptions {
  title?: string
  refined_prompt?: string
  status?: TaskStatus
  priority?: number
  claimed_by?: number | null
  claimed_at?: string | null
  completed_at?: string | null
  estimated_complexity?: TaskComplexity | null
  files_touched?: string[]
  error?: string | null
  retry_count?: number
}

/**
 * Create a new task
 */
export function createTask(options: CreateTaskOptions): TaskItem {
  ensureInitialized()
  const db = getDb()

  const id = uuidv4()
  const now = new Date().toISOString()
  const title = options.title || generateTitle(options.prompt)
  const mode = options.mode || 'quick'
  const priority = options.priority ?? 50
  const status: TaskStatus = mode === 'quick' ? 'pending' : 'draft'

  const stmt = db.prepare(`
    INSERT INTO tasks (id, title, original_prompt, status, priority, mode, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  stmt.run(id, title, options.prompt, status, priority, mode, now, now)

  return getTask(id)!
}

/**
 * Get a task by ID
 */
export function getTask(id: string): TaskItem | null {
  ensureInitialized()
  const db = getDb()

  const record = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRecord | undefined

  return record ? recordToItem(record) : null
}

/**
 * List tasks with optional filters
 */
export function listTasks(options: ListTasksOptions = {}): TaskItem[] {
  ensureInitialized()
  const db = getDb()

  let sql = 'SELECT * FROM tasks WHERE 1=1'
  const params: any[] = []

  if (options.status) {
    if (Array.isArray(options.status)) {
      sql += ` AND status IN (${options.status.map(() => '?').join(', ')})`
      params.push(...options.status)
    } else {
      sql += ' AND status = ?'
      params.push(options.status)
    }
  }

  if (options.claimedBy !== undefined) {
    sql += ' AND claimed_by = ?'
    params.push(options.claimedBy)
  }

  const allowedOrderBy = ['priority', 'created_at', 'updated_at'] as const
  const allowedOrder = ['ASC', 'DESC'] as const
  const orderBy = allowedOrderBy.includes(options.orderBy as any) ? options.orderBy! : 'created_at'
  const order = allowedOrder.includes(options.order as any) ? options.order! : 'DESC'
  sql += ` ORDER BY ${orderBy} ${order}`

  if (options.limit) {
    sql += ' LIMIT ?'
    params.push(options.limit)
  }

  const records = db.prepare(sql).all(...params) as TaskRecord[]
  return records.map(recordToItem)
}

/**
 * Update a task
 */
export function updateTask(id: string, updates: UpdateTaskOptions): TaskItem | null {
  ensureInitialized()
  const db = getDb()

  const fields: string[] = []
  const params: any[] = []

  if (updates.title !== undefined) {
    fields.push('title = ?')
    params.push(updates.title)
  }
  if (updates.refined_prompt !== undefined) {
    fields.push('refined_prompt = ?')
    params.push(updates.refined_prompt)
  }
  if (updates.status !== undefined) {
    fields.push('status = ?')
    params.push(updates.status)
  }
  if (updates.priority !== undefined) {
    fields.push('priority = ?')
    params.push(updates.priority)
  }
  if (updates.claimed_by !== undefined) {
    fields.push('claimed_by = ?')
    params.push(updates.claimed_by)
  }
  if (updates.claimed_at !== undefined) {
    fields.push('claimed_at = ?')
    params.push(updates.claimed_at)
  }
  if (updates.completed_at !== undefined) {
    fields.push('completed_at = ?')
    params.push(updates.completed_at)
  }
  if (updates.estimated_complexity !== undefined) {
    fields.push('estimated_complexity = ?')
    params.push(updates.estimated_complexity)
  }
  if (updates.files_touched !== undefined) {
    fields.push('files_touched = ?')
    params.push(JSON.stringify(updates.files_touched))
  }
  if (updates.error !== undefined) {
    fields.push('error = ?')
    params.push(updates.error)
  }
  if (updates.retry_count !== undefined) {
    fields.push('retry_count = ?')
    params.push(updates.retry_count)
  }

  if (fields.length === 0) return getTask(id)

  // Always update updated_at
  fields.push('updated_at = ?')
  params.push(new Date().toISOString())

  params.push(id)

  const sql = `UPDATE tasks SET ${fields.join(', ')} WHERE id = ?`
  db.prepare(sql).run(...params)

  return getTask(id)
}

/**
 * Delete a task
 */
export function deleteTask(id: string): boolean {
  ensureInitialized()
  const db = getDb()

  const result = db.prepare('DELETE FROM tasks WHERE id = ?').run(id)
  return result.changes > 0
}

// ===========================================
// DEPENDENCY OPERATIONS
// ===========================================

/**
 * Add a dependency between tasks
 */
export function addDependency(taskId: string, dependsOnTaskId: string): boolean {
  ensureInitialized()
  const db = getDb()

  // Check for circular dependency
  if (wouldCreateCycle(taskId, dependsOnTaskId)) {
    throw new Error('Adding this dependency would create a circular reference')
  }

  try {
    const now = new Date().toISOString()
    db.prepare(`
      INSERT INTO task_dependencies (task_id, depends_on_task_id, created_at)
      VALUES (?, ?, ?)
    `).run(taskId, dependsOnTaskId, now)
    return true
  } catch (e: any) {
    if (e.code === 'SQLITE_CONSTRAINT') {
      return false  // Already exists
    }
    throw e
  }
}

/**
 * Remove a dependency
 */
export function removeDependency(taskId: string, dependsOnTaskId: string): boolean {
  ensureInitialized()
  const db = getDb()

  const result = db.prepare(`
    DELETE FROM task_dependencies
    WHERE task_id = ? AND depends_on_task_id = ?
  `).run(taskId, dependsOnTaskId)

  return result.changes > 0
}

/**
 * Get dependencies for a task (tasks it depends on)
 */
export function getTaskDependencies(taskId: string): TaskItem[] {
  ensureInitialized()
  const db = getDb()

  const records = db.prepare(`
    SELECT t.* FROM tasks t
    JOIN task_dependencies d ON t.id = d.depends_on_task_id
    WHERE d.task_id = ?
  `).all(taskId) as TaskRecord[]

  return records.map(recordToItem)
}

/**
 * Get dependents of a task (tasks that depend on it)
 */
export function getTaskDependents(taskId: string): TaskItem[] {
  ensureInitialized()
  const db = getDb()

  const records = db.prepare(`
    SELECT t.* FROM tasks t
    JOIN task_dependencies d ON t.id = d.task_id
    WHERE d.depends_on_task_id = ?
  `).all(taskId) as TaskRecord[]

  return records.map(recordToItem)
}

/**
 * Check if adding a dependency would create a cycle
 */
function wouldCreateCycle(taskId: string, dependsOnTaskId: string): boolean {
  ensureInitialized()
  const db = getDb()

  // If taskId === dependsOnTaskId, it's a self-reference
  if (taskId === dependsOnTaskId) return true

  // BFS to check if dependsOnTaskId can reach taskId
  const visited = new Set<string>()
  const queue = [dependsOnTaskId]

  while (queue.length > 0) {
    const current = queue.shift()!
    if (visited.has(current)) continue
    visited.add(current)

    const deps = db.prepare(`
      SELECT depends_on_task_id FROM task_dependencies WHERE task_id = ?
    `).all(current) as { depends_on_task_id: string }[]

    for (const dep of deps) {
      if (dep.depends_on_task_id === taskId) return true
      queue.push(dep.depends_on_task_id)
    }
  }

  return false
}

/**
 * Check if all dependencies of a task are completed
 */
export function areDependenciesSatisfied(taskId: string): boolean {
  ensureInitialized()
  const db = getDb()

  const result = db.prepare(`
    SELECT COUNT(*) as count FROM task_dependencies d
    JOIN tasks t ON d.depends_on_task_id = t.id
    WHERE d.task_id = ? AND t.status != 'done'
  `).get(taskId) as { count: number }

  return result.count === 0
}

/**
 * Get all tasks that are blocked (have unsatisfied dependencies)
 */
export function getBlockedTasks(): TaskItem[] {
  ensureInitialized()
  const db = getDb()

  const records = db.prepare(`
    SELECT DISTINCT t.* FROM tasks t
    JOIN task_dependencies d ON t.id = d.task_id
    JOIN tasks dep ON d.depends_on_task_id = dep.id
    WHERE t.status = 'pending' AND dep.status != 'done'
  `).all() as TaskRecord[]

  return records.map(recordToItem)
}

// ===========================================
// CLARIFICATION OPERATIONS
// ===========================================

/**
 * Add a clarification message
 */
export function addClarificationMessage(
  taskId: string,
  role: 'system' | 'user' | 'assistant',
  content: string
): ClarificationMessage {
  ensureInitialized()
  const db = getDb()

  const id = uuidv4()
  const now = new Date().toISOString()

  db.prepare(`
    INSERT INTO clarifications (id, task_id, role, content, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, taskId, role, content, now)

  return { id, taskId, role, content, createdAt: now }
}

/**
 * Get clarification messages for a task
 */
export function getClarificationMessages(taskId: string): ClarificationMessage[] {
  ensureInitialized()
  const db = getDb()

  const rows = db.prepare(`
    SELECT id, task_id as taskId, role, content, created_at as createdAt
    FROM clarifications
    WHERE task_id = ?
    ORDER BY created_at ASC
  `).all(taskId) as ClarificationMessage[]

  return rows
}

// ===========================================
// REQUIREMENT OPERATIONS
// ===========================================

/**
 * Add a requirement to a task
 */
export function addRequirement(taskId: string, requirement: string): TaskRequirement {
  ensureInitialized()
  const db = getDb()

  const id = uuidv4()
  const now = new Date().toISOString()

  db.prepare(`
    INSERT INTO task_requirements (id, task_id, requirement, created_at)
    VALUES (?, ?, ?, ?)
  `).run(id, taskId, requirement, now)

  return { id, taskId, requirement, isCompleted: false, createdAt: now }
}

/**
 * Get requirements for a task
 */
export function getRequirements(taskId: string): TaskRequirement[] {
  ensureInitialized()
  const db = getDb()

  const rows = db.prepare(`
    SELECT id, task_id as taskId, requirement, is_completed as isCompleted, created_at as createdAt
    FROM task_requirements
    WHERE task_id = ?
    ORDER BY created_at ASC
  `).all(taskId) as any[]

  return rows.map(r => ({
    ...r,
    isCompleted: Boolean(r.isCompleted)
  }))
}

/**
 * Mark a requirement as completed
 */
export function completeRequirement(requirementId: string): boolean {
  ensureInitialized()
  const db = getDb()

  const result = db.prepare(`
    UPDATE task_requirements SET is_completed = 1 WHERE id = ?
  `).run(requirementId)

  return result.changes > 0
}

/**
 * Delete all requirements for a task
 */
export function deleteRequirements(taskId: string): number {
  ensureInitialized()
  const db = getDb()

  const result = db.prepare('DELETE FROM task_requirements WHERE task_id = ?').run(taskId)
  return result.changes
}

// ===========================================
// ASSIGNMENT HISTORY
// ===========================================

/**
 * Record an agent assignment
 */
export function recordAssignment(taskId: string, agentId: number): AgentAssignment {
  ensureInitialized()
  const db = getDb()

  const id = uuidv4()
  const now = new Date().toISOString()

  db.prepare(`
    INSERT INTO agent_assignments (id, task_id, agent_id, assigned_at)
    VALUES (?, ?, ?, ?)
  `).run(id, taskId, agentId, now)

  return { id, taskId, agentId, assignedAt: now, releasedAt: null, releaseReason: null }
}

/**
 * Release an assignment
 */
export function releaseAssignment(
  taskId: string,
  agentId: number,
  reason: 'completed' | 'failed' | 'timeout' | 'manual'
): boolean {
  ensureInitialized()
  const db = getDb()

  const now = new Date().toISOString()
  const result = db.prepare(`
    UPDATE agent_assignments
    SET released_at = ?, release_reason = ?
    WHERE task_id = ? AND agent_id = ? AND released_at IS NULL
  `).run(now, reason, taskId, agentId)

  return result.changes > 0
}

/**
 * Get assignment history for a task
 */
export function getAssignmentHistory(taskId: string): AgentAssignment[] {
  ensureInitialized()
  const db = getDb()

  return db.prepare(`
    SELECT id, task_id as taskId, agent_id as agentId,
           assigned_at as assignedAt, released_at as releasedAt,
           release_reason as releaseReason
    FROM agent_assignments
    WHERE task_id = ?
    ORDER BY assigned_at DESC
  `).all(taskId) as AgentAssignment[]
}

// ===========================================
// STATISTICS
// ===========================================

/**
 * Get task counts by status
 */
export function getTaskCounts(): Record<TaskStatus, number> {
  ensureInitialized()
  const db = getDb()

  const rows = db.prepare(`
    SELECT status, COUNT(*) as count FROM tasks GROUP BY status
  `).all() as { status: TaskStatus; count: number }[]

  const counts: Record<TaskStatus, number> = {
    draft: 0,
    pending: 0,
    claimed: 0,
    in_progress: 0,
    done: 0,
    failed: 0
  }

  for (const row of rows) {
    counts[row.status] = row.count
  }

  return counts
}

// Export all functions
export const taskDb = {
  createTask,
  getTask,
  listTasks,
  updateTask,
  deleteTask,
  addDependency,
  removeDependency,
  getTaskDependencies,
  getTaskDependents,
  areDependenciesSatisfied,
  getBlockedTasks,
  addClarificationMessage,
  getClarificationMessages,
  addRequirement,
  getRequirements,
  completeRequirement,
  deleteRequirements,
  recordAssignment,
  releaseAssignment,
  getAssignmentHistory,
  getTaskCounts
}

export default taskDb
