'use client'

import { useState, useEffect } from 'react'
import {
  Plus,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  ChevronRight,
  Trash2,
  RefreshCw,
  FileText,
  X,
  Calendar,
  User,
  GitBranch,
  Sparkles
} from 'lucide-react'
import { useAppStore, useFilteredTaskItems, useSelectedTaskItem } from '@/stores/app-store'
import { useSocket } from '@/hooks/use-socket'
import { TaskCreator } from './task-creator'
import { TaskClarifier } from './task-clarifier'
import type { TaskItem, TaskStatus } from '@/lib/types'

type TaskItemFilter = 'all' | 'draft' | 'pending' | 'claimed' | 'in_progress' | 'done' | 'failed'

const statusConfig: Record<TaskStatus, { icon: any; color: string; bg: string; label: string }> = {
  draft: { icon: FileText, color: 'text-gray-400', bg: 'bg-gray-700', label: 'Draft' },
  pending: { icon: Clock, color: 'text-yellow-400', bg: 'bg-yellow-900/20', label: 'Pending' },
  claimed: { icon: Loader2, color: 'text-blue-400', bg: 'bg-blue-900/20', label: 'Claimed' },
  in_progress: { icon: Loader2, color: 'text-blue-400', bg: 'bg-blue-900/20', label: 'In Progress' },
  done: { icon: CheckCircle, color: 'text-green-400', bg: 'bg-green-900/20', label: 'Done' },
  failed: { icon: XCircle, color: 'text-red-400', bg: 'bg-red-900/20', label: 'Failed' }
}

export function TaskQueueView() {
  const tasks = useFilteredTaskItems()
  const {
    queueState,
    taskItemFilter,
    setTaskItemFilter,
    selectedTaskId,
    selectTask,
    isCreatingTask,
    setCreatingTask,
    isClarifying,
    setClarifying,
    removeTaskItem,
    setTaskItems,
    setQueueState
  } = useAppStore()

  const { subscribeToTasks, requestQueueState } = useSocket()

  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null)
  const [retryingTaskId, setRetryingTaskId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  // Fetch tasks on mount
  useEffect(() => {
    const fetchTasks = async () => {
      try {
        // Fetch tasks via API
        const tasksResponse = await fetch('/api/v2/tasks')
        if (tasksResponse.ok) {
          const data = await tasksResponse.json()
          setTaskItems(data.tasks || [])
        }

        // Fetch queue state via API
        const queueResponse = await fetch('/api/v2/queue')
        if (queueResponse.ok) {
          const data = await queueResponse.json()
          setQueueState(data)
        }
      } catch (err) {
        console.error('Failed to fetch tasks:', err)
      } finally {
        setIsLoading(false)
      }
    }

    fetchTasks()

    // Also subscribe via socket for real-time updates
    subscribeToTasks()
    requestQueueState()
  }, [setTaskItems, setQueueState, subscribeToTasks, requestQueueState])

  const handleDeleteTask = async (taskId: string) => {
    setDeletingTaskId(taskId)
    try {
      const response = await fetch(`/api/v2/tasks/${taskId}`, { method: 'DELETE' })
      if (response.ok) {
        removeTaskItem(taskId)
      }
    } catch (err) {
      console.error('Failed to delete task:', err)
    } finally {
      setDeletingTaskId(null)
    }
  }

  const handleRetryTask = async (taskId: string) => {
    setRetryingTaskId(taskId)
    try {
      const response = await fetch(`/api/v2/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'pending' })
      })
      if (!response.ok) {
        console.error('Failed to retry task')
      }
    } catch (err) {
      console.error('Failed to retry task:', err)
    } finally {
      setRetryingTaskId(null)
    }
  }

  const filterOptions: { value: TaskItemFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Pending' },
    { value: 'in_progress', label: 'Active' },
    { value: 'done', label: 'Done' },
    { value: 'failed', label: 'Failed' }
  ]

  const selectedTask = useSelectedTaskItem()

  return (
    <div className="h-full flex bg-gray-900">
      {/* Main list */}
      <div className={`flex-1 flex flex-col transition-all ${selectedTask ? 'max-w-[calc(100%-400px)]' : ''}`}>
      {/* Header */}
      <div className="p-4 border-b border-gray-700">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-white">Task Queue</h2>
          <button
            onClick={() => setCreatingTask(true)}
            className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            New Task
          </button>
        </div>

        {/* Queue stats */}
        {queueState && (
          <div className="grid grid-cols-5 gap-2 text-center">
            <div className="p-2 bg-gray-800 rounded-lg">
              <p className="text-lg font-bold text-yellow-400">{queueState.pending}</p>
              <p className="text-xs text-gray-400">Pending</p>
            </div>
            <div className="p-2 bg-gray-800 rounded-lg">
              <p className="text-lg font-bold text-orange-400">{queueState.blocked}</p>
              <p className="text-xs text-gray-400">Blocked</p>
            </div>
            <div className="p-2 bg-gray-800 rounded-lg">
              <p className="text-lg font-bold text-blue-400">{queueState.inProgress}</p>
              <p className="text-xs text-gray-400">Active</p>
            </div>
            <div className="p-2 bg-gray-800 rounded-lg">
              <p className="text-lg font-bold text-green-400">{queueState.completed}</p>
              <p className="text-xs text-gray-400">Done</p>
            </div>
            <div className="p-2 bg-gray-800 rounded-lg">
              <p className="text-lg font-bold text-red-400">{queueState.failed}</p>
              <p className="text-xs text-gray-400">Failed</p>
            </div>
          </div>
        )}

        {/* Filter tabs */}
        <div className="flex gap-1 bg-gray-800 p-1 rounded-lg mt-4">
          {filterOptions.map((option) => (
            <button
              key={option.value}
              onClick={() => setTaskItemFilter(option.value)}
              className={`flex-1 px-2 py-1.5 text-xs rounded-md transition-colors ${
                taskItemFilter === option.value
                  ? 'bg-gray-600 text-white'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* Task list */}
      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 text-gray-400 animate-spin" />
          </div>
        ) : tasks.length === 0 ? (
          <div className="text-center text-gray-500 py-12">
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p className="text-sm">No tasks</p>
            <p className="text-xs mt-1">Create a new task to get started</p>
          </div>
        ) : (
          <div className="space-y-2">
            {tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                isSelected={selectedTaskId === task.id}
                onSelect={() => selectTask(task.id)}
                onDelete={() => handleDeleteTask(task.id)}
                onRetry={() => handleRetryTask(task.id)}
                onClarify={() => {
                  selectTask(task.id)
                  setClarifying(true)
                }}
                isDeleting={deletingTaskId === task.id}
                isRetrying={retryingTaskId === task.id}
              />
            ))}
          </div>
        )}
      </div>

      {/* Modals */}
      <TaskCreator isOpen={isCreatingTask} onClose={() => setCreatingTask(false)} />
      <TaskClarifier isOpen={isClarifying} onClose={() => setClarifying(false)} />
      </div>

      {/* Task Detail Panel */}
      {selectedTask && (
        <TaskDetailPanel
          task={selectedTask}
          onClose={() => selectTask(null)}
          onDelete={() => handleDeleteTask(selectedTask.id)}
          onRetry={() => handleRetryTask(selectedTask.id)}
          onClarify={() => setClarifying(true)}
          isDeleting={deletingTaskId === selectedTask.id}
          isRetrying={retryingTaskId === selectedTask.id}
        />
      )}
    </div>
  )
}

interface TaskCardProps {
  task: TaskItem
  isSelected: boolean
  onSelect: () => void
  onDelete: () => void
  onRetry: () => void
  onClarify: () => void
  isDeleting: boolean
  isRetrying: boolean
}

function TaskCard({
  task,
  isSelected,
  onSelect,
  onDelete,
  onRetry,
  onClarify,
  isDeleting,
  isRetrying
}: TaskCardProps) {
  const config = statusConfig[task.status]
  const StatusIcon = config.icon
  const isActive = task.status === 'claimed' || task.status === 'in_progress'
  const canDelete = !isActive && task.status !== 'done'
  const canRetry = task.status === 'failed'
  const needsClarification = task.status === 'draft'

  return (
    <div
      onClick={onSelect}
      className={`p-3 rounded-lg border cursor-pointer transition-all ${
        isSelected
          ? 'border-blue-500 bg-blue-500/10'
          : `border-gray-700 hover:border-gray-600 ${config.bg}`
      }`}
    >
      <div className="flex items-start gap-3">
        {/* Status icon */}
        <div className={`mt-0.5 ${config.color}`}>
          <StatusIcon className={`w-4 h-4 ${isActive ? 'animate-spin' : ''}`} />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-medium text-white truncate">{task.title}</p>
            <span className={`px-1.5 py-0.5 text-xs rounded ${config.bg} ${config.color}`}>
              {config.label}
            </span>
            {task.priority > 70 && (
              <span className="px-1.5 py-0.5 text-xs rounded bg-orange-900/30 text-orange-400">
                High Priority
              </span>
            )}
          </div>

          <p className="text-xs text-gray-400 truncate mt-1">
            {task.refinedPrompt || task.originalPrompt}
          </p>

          {/* Metadata */}
          <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
            {task.claimedBy !== null && (
              <span>Agent #{task.claimedBy}</span>
            )}
            {task.estimatedComplexity && (
              <span className="capitalize">{task.estimatedComplexity} complexity</span>
            )}
            {task.error && (
              <span className="text-red-400 truncate flex items-center gap-1">
                <AlertCircle className="w-3 h-3" />
                {task.error}
              </span>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1">
          {needsClarification && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                onClarify()
              }}
              className="p-1.5 rounded-lg hover:bg-gray-700 text-purple-400 transition-colors"
              title="Continue clarification"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          {canRetry && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                onRetry()
              }}
              disabled={isRetrying}
              className="p-1.5 rounded-lg hover:bg-gray-700 text-yellow-400 transition-colors disabled:opacity-50"
              title="Retry task"
            >
              {isRetrying ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
            </button>
          )}

          {canDelete && (
            <button
              onClick={(e) => {
                e.stopPropagation()
                onDelete()
              }}
              disabled={isDeleting}
              className="p-1.5 rounded-lg hover:bg-gray-700 text-red-400 transition-colors disabled:opacity-50"
              title="Delete task"
            >
              {isDeleting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// Task Detail Panel Component
interface TaskDetailPanelProps {
  task: TaskItem
  onClose: () => void
  onDelete: () => void
  onRetry: () => void
  onClarify: () => void
  isDeleting: boolean
  isRetrying: boolean
}

function TaskDetailPanel({
  task,
  onClose,
  onDelete,
  onRetry,
  onClarify,
  isDeleting,
  isRetrying
}: TaskDetailPanelProps) {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const config = statusConfig[task.status]
  const StatusIcon = config.icon
  const isActive = task.status === 'claimed' || task.status === 'in_progress'
  const canDelete = !isActive
  const canRetry = task.status === 'failed'
  const needsClarification = task.status === 'draft'

  const handleDelete = () => {
    onDelete()
    setShowDeleteConfirm(false)
  }

  const formatDate = (date: Date | null) => {
    if (!date) return 'N/A'
    return new Date(date).toLocaleString()
  }

  return (
    <div className="w-[400px] h-full border-l border-gray-700 bg-gray-900 flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-700">
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <StatusIcon className={`w-5 h-5 ${config.color} ${isActive ? 'animate-spin' : ''}`} />
              <span className={`px-2 py-0.5 text-xs rounded ${config.bg} ${config.color}`}>
                {config.label}
              </span>
              {task.priority > 70 && (
                <span className="px-2 py-0.5 text-xs rounded bg-orange-900/30 text-orange-400">
                  High Priority
                </span>
              )}
            </div>
            <h2 className="text-lg font-semibold text-white truncate">{task.title}</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-700 transition-colors flex-shrink-0"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {/* Original Prompt */}
        <div>
          <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2">
            Original Request
          </h3>
          <p className="text-sm text-gray-200 bg-gray-800 rounded-lg p-3">
            {task.originalPrompt}
          </p>
        </div>

        {/* Refined Prompt (if available) */}
        {task.refinedPrompt && (
          <div>
            <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Refined Requirements
            </h3>
            <p className="text-sm text-gray-200 bg-gray-800 rounded-lg p-3 whitespace-pre-wrap">
              {task.refinedPrompt}
            </p>
          </div>
        )}

        {/* Files to touch */}
        {task.filesTouched && task.filesTouched.length > 0 && (
          <div>
            <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-2 flex items-center gap-1">
              <GitBranch className="w-3 h-3" />
              Files to Modify
            </h3>
            <div className="space-y-1">
              {task.filesTouched.map((file, idx) => (
                <div key={idx} className="text-sm text-gray-300 bg-gray-800 rounded px-2 py-1 font-mono">
                  {file}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Metadata */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">
              Priority
            </h3>
            <p className="text-sm text-white">{task.priority}/100</p>
          </div>

          {task.estimatedComplexity && (
            <div>
              <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">
                Complexity
              </h3>
              <p className="text-sm text-white capitalize">{task.estimatedComplexity}</p>
            </div>
          )}

          <div>
            <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1">
              <Calendar className="w-3 h-3" />
              Created
            </h3>
            <p className="text-sm text-white">{formatDate(task.createdAt)}</p>
          </div>

          {task.claimedBy !== null && (
            <div>
              <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1 flex items-center gap-1">
                <User className="w-3 h-3" />
                Claimed By
              </h3>
              <p className="text-sm text-white">Agent #{task.claimedBy}</p>
            </div>
          )}

          {task.completedAt && (
            <div>
              <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">
                Completed
              </h3>
              <p className="text-sm text-white">{formatDate(task.completedAt)}</p>
            </div>
          )}

          {task.retryCount > 0 && (
            <div>
              <h3 className="text-xs font-medium text-gray-400 uppercase tracking-wide mb-1">
                Retry Count
              </h3>
              <p className="text-sm text-white">{task.retryCount}</p>
            </div>
          )}
        </div>

        {/* Error (if failed) */}
        {task.error && (
          <div>
            <h3 className="text-xs font-medium text-red-400 uppercase tracking-wide mb-2 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" />
              Error
            </h3>
            <p className="text-sm text-red-300 bg-red-900/20 border border-red-800 rounded-lg p-3">
              {task.error}
            </p>
          </div>
        )}
      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-gray-700 space-y-3">
        {/* Delete confirmation */}
        {showDeleteConfirm ? (
          <div className="bg-red-900/20 border border-red-700 rounded-lg p-3">
            <p className="text-sm text-red-300 mb-3">
              Are you sure you want to delete this task? This action cannot be undone.
            </p>
            <div className="flex gap-2">
              <button
                onClick={handleDelete}
                disabled={isDeleting}
                className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-red-600 hover:bg-red-500 disabled:bg-red-800 text-white text-sm rounded-lg transition-colors"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    Yes, Delete
                  </>
                )}
              </button>
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 px-3 py-2 bg-gray-700 hover:bg-gray-600 text-white text-sm rounded-lg transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            {needsClarification && (
              <button
                onClick={onClarify}
                className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-purple-600 hover:bg-purple-500 text-white text-sm rounded-lg transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                Continue Clarification
              </button>
            )}

            {canRetry && (
              <button
                onClick={onRetry}
                disabled={isRetrying}
                className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-yellow-600 hover:bg-yellow-500 disabled:bg-yellow-800 text-white text-sm rounded-lg transition-colors"
              >
                {isRetrying ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Retrying...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Retry Task
                  </>
                )}
              </button>
            )}

            {canDelete && (
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="flex items-center justify-center gap-2 px-3 py-2 bg-gray-700 hover:bg-red-600 text-gray-300 hover:text-white text-sm rounded-lg transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                Delete
              </button>
            )}
          </div>
        )}

        {/* Info message for active tasks */}
        {isActive && (
          <p className="text-xs text-gray-500 text-center">
            This task is currently being worked on and cannot be deleted.
          </p>
        )}
      </div>
    </div>
  )
}
