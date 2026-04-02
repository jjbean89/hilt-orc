import { getDb, transaction } from '../db/client'
import {
  taskDb,
  listTasks,
  getTask,
  updateTask,
  areDependenciesSatisfied,
  getBlockedTasks,
  recordAssignment,
  releaseAssignment,
  addDependency,
  getTaskCounts
} from './task-db'
import type {
  TaskItem,
  TaskStatus,
  QueueState,
  ConflictInfo
} from '../types'

// Track failed tasks per agent to avoid retry loops
const agentFailedTasks = new Map<number, Set<string>>()

/**
 * TaskQueueService manages task scheduling and agent coordination
 */
export class TaskQueueService {
  /**
   * Get the next available task for an agent
   * Returns highest priority pending task where all dependencies are satisfied
   */
  getNextAvailableTask(agentId: number): TaskItem | null {
    // Get all pending tasks sorted by priority
    const pendingTasks = listTasks({
      status: 'pending',
      orderBy: 'priority',
      order: 'DESC'
    })

    // Get failed tasks for this agent
    const failedSet = agentFailedTasks.get(agentId) || new Set()

    // Find first task with satisfied dependencies that agent hasn't failed on
    for (const task of pendingTasks) {
      // Skip tasks this agent has failed on
      if (failedSet.has(task.id)) {
        continue
      }

      // Check if all dependencies are satisfied
      if (areDependenciesSatisfied(task.id)) {
        return task
      }
    }

    return null
  }

  /**
   * Attempt to claim a task for an agent (atomic operation)
   * Returns true if claim successful, false if already claimed
   */
  claimTask(taskId: string, agentId: number): boolean {
    const db = getDb()

    return transaction(() => {
      // Check task is still pending and unclaimed
      const task = getTask(taskId)
      if (!task) return false
      if (task.status !== 'pending') return false
      if (task.claimedBy !== null) return false

      // Check for file conflicts and auto-block
      const conflicts = this.detectConflicts(taskId)
      if (conflicts.length > 0) {
        // Auto-add dependencies to conflicting in-progress tasks
        for (const conflict of conflicts) {
          addDependency(taskId, conflict.taskId)
        }
        // Don't claim yet - need to wait for dependencies
        return false
      }

      // Claim the task
      const now = new Date().toISOString()
      updateTask(taskId, {
        status: 'claimed',
        claimed_by: agentId,
        claimed_at: now
      })

      // Record assignment
      recordAssignment(taskId, agentId)

      return true
    })
  }

  /**
   * Start working on a claimed task
   */
  startTask(taskId: string, agentId: number): boolean {
    const task = getTask(taskId)
    if (!task) return false
    if (task.status !== 'claimed') return false
    if (task.claimedBy !== agentId) return false

    updateTask(taskId, { status: 'in_progress' })
    return true
  }

  /**
   * Mark a task as completed
   */
  completeTask(taskId: string, agentId: number): boolean {
    const task = getTask(taskId)
    if (!task) return false
    if (task.claimedBy !== agentId) return false

    const now = new Date().toISOString()
    updateTask(taskId, {
      status: 'done',
      completed_at: now,
      error: null
    })

    // Release assignment
    releaseAssignment(taskId, agentId, 'completed')

    // Clear from failed set if present
    const failedSet = agentFailedTasks.get(agentId)
    if (failedSet) {
      failedSet.delete(taskId)
    }

    return true
  }

  /**
   * Mark a task as failed
   */
  failTask(taskId: string, agentId: number, error: string): boolean {
    const task = getTask(taskId)
    if (!task) return false

    updateTask(taskId, {
      status: 'failed',
      error,
      retry_count: task.retryCount + 1
    })

    // Release assignment
    if (task.claimedBy === agentId) {
      releaseAssignment(taskId, agentId, 'failed')
    }

    // Track failed task for this agent
    let failedSet = agentFailedTasks.get(agentId)
    if (!failedSet) {
      failedSet = new Set()
      agentFailedTasks.set(agentId, failedSet)
    }
    failedSet.add(taskId)

    return true
  }

  /**
   * Release a task back to pending (for retry or manual release)
   */
  releaseTask(taskId: string, reason: 'timeout' | 'manual'): boolean {
    const task = getTask(taskId)
    if (!task) return false

    const agentId = task.claimedBy
    updateTask(taskId, {
      status: 'pending',
      claimed_by: null,
      claimed_at: null
    })

    if (agentId) {
      releaseAssignment(taskId, agentId, reason)
    }

    return true
  }

  /**
   * Retry a failed task
   */
  retryTask(taskId: string): boolean {
    const task = getTask(taskId)
    if (!task) return false
    if (task.status !== 'failed') return false

    updateTask(taskId, {
      status: 'pending',
      claimed_by: null,
      claimed_at: null,
      error: null
    })

    // Clear from all agents' failed sets
    for (const [_, failedSet] of agentFailedTasks) {
      failedSet.delete(taskId)
    }

    return true
  }

  /**
   * Update task priority
   */
  reorderTask(taskId: string, newPriority: number): boolean {
    const task = getTask(taskId)
    if (!task) return false

    // Clamp priority to valid range
    const priority = Math.max(1, Math.min(100, newPriority))
    updateTask(taskId, { priority })

    return true
  }

  /**
   * Detect file conflicts with in-progress tasks
   */
  detectConflicts(taskId: string): ConflictInfo[] {
    const task = getTask(taskId)
    if (!task) return []

    const taskFiles = task.filesTouched
    if (taskFiles.length === 0) return []

    // Get all in-progress tasks
    const inProgress = listTasks({ status: 'in_progress' })
    const conflicts: ConflictInfo[] = []

    for (const other of inProgress) {
      if (other.id === taskId) continue

      const otherFiles = other.filesTouched
      const overlap = taskFiles.filter(f => otherFiles.includes(f))

      if (overlap.length > 0) {
        conflicts.push({
          taskId: other.id,
          agentId: other.claimedBy,
          files: overlap
        })
      }
    }

    return conflicts
  }

  /**
   * Get current queue state
   */
  getQueueState(): QueueState {
    const counts = getTaskCounts()
    const blocked = getBlockedTasks()

    // Get next available tasks (top 5 ready tasks)
    const pendingTasks = listTasks({
      status: 'pending',
      orderBy: 'priority',
      order: 'DESC',
      limit: 10
    })

    const nextAvailable = pendingTasks
      .filter(task => areDependenciesSatisfied(task.id))
      .slice(0, 5)

    return {
      pending: counts.pending,
      blocked: blocked.length,
      inProgress: counts.claimed + counts.in_progress,
      completed: counts.done,
      failed: counts.failed,
      nextAvailable
    }
  }

  /**
   * Get tasks currently claimed or in progress by an agent
   */
  getAgentTasks(agentId: number): TaskItem[] {
    return listTasks({
      status: ['claimed', 'in_progress'],
      claimedBy: agentId
    })
  }

  /**
   * Check for stale tasks (claimed but not started in time)
   */
  reclaimStaleTasks(staleThresholdMs: number = 30 * 60 * 1000): number {
    const staleCandidates = listTasks({ status: ['claimed', 'in_progress'] })
    const now = Date.now()
    let reclaimed = 0

    for (const task of staleCandidates) {
      if (task.claimedAt) {
        const claimAge = now - task.claimedAt.getTime()
        if (claimAge > staleThresholdMs) {
          this.releaseTask(task.id, 'timeout')
          reclaimed++
        }
      }
    }

    return reclaimed
  }

  /**
   * Clear failed task tracking for an agent
   */
  clearAgentFailedTasks(agentId: number): void {
    agentFailedTasks.delete(agentId)
  }

  /**
   * Clear all failed task tracking
   */
  clearAllFailedTasks(): void {
    agentFailedTasks.clear()
  }
}

// Export singleton instance
export const taskQueue = new TaskQueueService()

export default taskQueue
