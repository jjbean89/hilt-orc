'use client'

import React, { useState } from 'react'
import { useAppStore } from '@/stores/app-store'
import type { VerticalTab, TaskItem, AgentState } from '@/lib/types'

interface VerticalTabProps {
  tab: VerticalTab
  onClose: () => void
}

const TaskVerticalTab: React.FC<VerticalTabProps> = ({ tab, onClose }) => {
  const [isEditing, setIsEditing] = useState(false)
  const [editPrompt, setEditPrompt] = useState('')
  const [isDeleting, setIsDeleting] = useState(false)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [isMovingToPending, setIsMovingToPending] = useState(false)

  const taskItems = useAppStore(state => state.taskItems)
  const setTaskItems = useAppStore(state => state.setTaskItems)

  const task = taskItems.find(t => t.id === tab.itemId)

  if (!task) return null

  const handleEdit = () => {
    setEditPrompt(task.refinedPrompt || task.originalPrompt)
    setIsEditing(true)
  }

  const handleSave = async () => {
    await fetch(`/api/v2/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refinedPrompt: editPrompt })
    })

    // Refresh tasks
    const res = await fetch('/api/v2/tasks')
    const data = await res.json()
    setTaskItems(data.tasks || [])

    setIsEditing(false)
  }

  const handleCancel = () => {
    setIsEditing(false)
    setEditPrompt('')
  }

  const handleDelete = async () => {
    setIsDeleting(true)
    try {
      const response = await fetch(`/api/v2/tasks/${task.id}`, {
        method: 'DELETE'
      })

      if (response.ok) {
        // Refresh tasks
        const res = await fetch('/api/v2/tasks')
        const data = await res.json()
        setTaskItems(data.tasks || [])
        onClose()
      } else {
        const data = await response.json()
        alert(data.error || 'Failed to delete task')
      }
    } catch (err) {
      console.error('Failed to delete task:', err)
      alert('Failed to delete task')
    } finally {
      setIsDeleting(false)
      setShowDeleteConfirm(false)
    }
  }

  const handleMoveToPending = async () => {
    setIsMovingToPending(true)
    try {
      const response = await fetch(`/api/v2/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'pending' })
      })

      if (response.ok) {
        // Refresh tasks
        const res = await fetch('/api/v2/tasks')
        const data = await res.json()
        setTaskItems(data.tasks || [])
      } else {
        const data = await response.json()
        alert(data.error || 'Failed to move task to pending')
      }
    } catch (err) {
      console.error('Failed to move task to pending:', err)
      alert('Failed to move task to pending')
    } finally {
      setIsMovingToPending(false)
    }
  }

  const canDelete = !['claimed', 'in_progress'].includes(task.status)
  const canMoveToPending = task.status === 'failed'

  const getStatusColor = (status: TaskItem['status']) => {
    switch (status) {
      case 'done': return 'var(--status-complete)'
      case 'in_progress':
      case 'claimed': return 'var(--status-in-progress)'
      case 'failed': return 'var(--accent-red)'
      default: return 'var(--status-todo)'
    }
  }

  return (
    <div
      className="relative flex flex-col flex-shrink-0 overflow-hidden"
      style={{
        width: '22.22%',
        background: 'var(--bg-primary)'
      }}
    >
      {/* Divider */}
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: '10px',
          bottom: '10px',
          width: '1px',
          background: 'var(--ui-border)'
        }}
      />

      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-2 right-2 flex items-center justify-center transition-colors hover:bg-bg-tertiary"
        style={{
          width: '24px',
          height: '24px',
          color: 'var(--text-secondary)',
          borderRadius: '6px',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer'
        }}
      >
        ×
      </button>

      {/* Content */}
      <div className="p-4 overflow-y-auto flex-1">
        <div
          style={{
            fontSize: '10px',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            marginBottom: '4px'
          }}
        >
          Task
        </div>
        <div
          style={{
            fontSize: '13px',
            fontWeight: 'bold',
            marginBottom: '12px',
            color: 'var(--text-primary)'
          }}
        >
          {task.title}
        </div>

        {/* Status */}
        <div style={{ marginBottom: '12px' }}>
          <span
            style={{
              fontSize: '11px',
              padding: '2px 8px',
              borderRadius: '4px',
              background: getStatusColor(task.status),
              color: 'var(--text-white)'
            }}
          >
            {task.status.replace('_', ' ')}
          </span>
        </div>

        {/* Claimed by */}
        {task.claimedBy && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
              Claimed By
            </div>
            <div style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
              Agent {task.claimedBy}
            </div>
          </div>
        )}

        {/* Priority */}
        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
            Priority
          </div>
          <div style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
            {task.priority}
          </div>
        </div>

        {/* Content */}
        {isEditing ? (
          <div>
            <textarea
              value={editPrompt}
              onChange={(e) => setEditPrompt(e.target.value)}
              className="w-full resize-none mb-2"
              style={{
                background: 'var(--bg-secondary)',
                border: '1px solid var(--ui-input-border)',
                borderRadius: '4px',
                color: 'var(--text-primary)',
                fontSize: '12px',
                padding: '6px 8px',
                outline: 'none',
                minHeight: '200px',
                fontFamily: 'monospace'
              }}
              autoFocus
            />
            <div className="flex gap-2">
              <button
                onClick={handleSave}
                style={{
                  flex: 1,
                  padding: '4px 8px',
                  fontSize: '11px',
                  background: 'var(--ui-button-primary)',
                  color: 'var(--text-white)',
                  border: 'none',
                  borderRadius: '3px',
                  cursor: 'pointer'
                }}
              >
                Save
              </button>
              <button
                onClick={handleCancel}
                style={{
                  flex: 1,
                  padding: '4px 8px',
                  fontSize: '11px',
                  background: 'transparent',
                  color: '#888888',
                  border: '1px solid var(--ui-input-border)',
                  borderRadius: '3px',
                  cursor: 'pointer'
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
              Prompt
            </div>
            <pre
              onClick={task.status === 'pending' || task.status === 'draft' ? handleEdit : undefined}
              className={task.status === 'pending' || task.status === 'draft' ? 'cursor-pointer hover:bg-bg-secondary' : ''}
              style={{
                color: 'var(--text-secondary)',
                lineHeight: '1.5',
                whiteSpace: 'pre-wrap',
                fontSize: '11px',
                fontFamily: 'monospace',
                background: 'var(--bg-secondary)',
                padding: '8px',
                borderRadius: '4px',
                margin: 0
              }}
            >
              {task.refinedPrompt || task.originalPrompt}
            </pre>
            {(task.status === 'pending' || task.status === 'draft') && (
              <div style={{ fontSize: '10px', color: 'var(--text-muted)', marginTop: '4px' }}>
                Click to edit
              </div>
            )}
          </div>
        )}

        {/* Error message */}
        {task.error && (
          <div style={{ marginTop: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--accent-red)', marginBottom: '4px' }}>
              Error
            </div>
            <div style={{ color: 'var(--accent-red)', fontSize: '12px' }}>
              {task.error}
            </div>
          </div>
        )}

        {/* Delete section */}
        {canDelete && (
          <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--ui-border)' }}>
            {showDeleteConfirm ? (
              <div>
                <div style={{ fontSize: '12px', color: 'var(--accent-red)', marginBottom: '8px' }}>
                  Are you sure you want to delete this task?
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={handleDelete}
                    disabled={isDeleting}
                    style={{
                      flex: 1,
                      padding: '6px 12px',
                      fontSize: '11px',
                      background: 'var(--accent-red)',
                      color: 'var(--text-white)',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: isDeleting ? 'not-allowed' : 'pointer',
                      opacity: isDeleting ? 0.7 : 1
                    }}
                  >
                    {isDeleting ? 'Deleting...' : 'Yes, Delete'}
                  </button>
                  <button
                    onClick={() => setShowDeleteConfirm(false)}
                    disabled={isDeleting}
                    style={{
                      flex: 1,
                      padding: '6px 12px',
                      fontSize: '11px',
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      border: '1px solid var(--ui-input-border)',
                      borderRadius: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="w-full transition-colors cursor-pointer"
                style={{
                  background: 'transparent',
                  color: 'var(--accent-red)',
                  border: '1px solid var(--accent-red)',
                  borderRadius: '4px',
                  padding: '6px 12px',
                  fontSize: '12px'
                }}
              >
                Delete Task
              </button>
            )}
          </div>
        )}

        {/* Move to Pending section (retry failed tasks) */}
        {canMoveToPending && (
          <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--ui-border)' }}>
            <button
              onClick={handleMoveToPending}
              disabled={isMovingToPending}
              className="w-full transition-colors cursor-pointer"
              style={{
                background: 'transparent',
                color: 'var(--accent-blue)',
                border: '1px solid var(--accent-blue)',
                borderRadius: '4px',
                padding: '6px 12px',
                fontSize: '12px',
                opacity: isMovingToPending ? 0.7 : 1,
                cursor: isMovingToPending ? 'not-allowed' : 'pointer'
              }}
            >
              {isMovingToPending ? 'Retrying...' : 'Retry Task'}
            </button>
            <div style={{ marginTop: '8px', fontSize: '10px', color: 'var(--text-muted)' }}>
              This will move the task back to the pending queue
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

const AgentVerticalTab: React.FC<VerticalTabProps> = ({ tab, onClose }) => {
  const agents = useAppStore(state => state.agents)

  const agent = agents.find(a => a.id === Number(tab.itemId))

  if (!agent) return null

  const getStatusColor = (status: AgentState['status']) => {
    switch (status) {
      case 'working':
      case 'claiming':
        return 'var(--status-working)'
      case 'idle':
      case 'completed':
        return 'var(--status-idle)'
      case 'initializing':
      case 'starting':
        return 'var(--accent-blue)'
      case 'error':
      case 'stopping':
        return 'var(--accent-red)'
      default:
        return 'var(--status-disconnected)'
    }
  }

  const handleStopAgent = async () => {
    await fetch(`/api/agents/${agent.id}`, { method: 'DELETE' })
  }

  return (
    <div
      className="relative flex flex-col flex-shrink-0 overflow-hidden"
      style={{
        width: '22.22%',
        background: 'var(--bg-primary)'
      }}
    >
      {/* Divider */}
      <div
        style={{
          position: 'absolute',
          right: 0,
          top: '10px',
          bottom: '10px',
          width: '1px',
          background: 'var(--ui-border)'
        }}
      />

      {/* Close button */}
      <button
        onClick={onClose}
        className="absolute top-2 right-2 flex items-center justify-center transition-colors hover:bg-bg-tertiary"
        style={{
          width: '24px',
          height: '24px',
          color: 'var(--text-secondary)',
          borderRadius: '6px',
          border: 'none',
          background: 'transparent',
          cursor: 'pointer'
        }}
      >
        ×
      </button>

      {/* Content */}
      <div className="p-4 overflow-y-auto flex-1">
        <div
          style={{
            fontSize: '10px',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            marginBottom: '4px'
          }}
        >
          Agent
        </div>
        <div
          style={{
            fontSize: '13px',
            fontWeight: 'bold',
            marginBottom: '12px',
            color: 'var(--text-primary)'
          }}
        >
          Agent {agent.id}
        </div>

        {/* Status */}
        <div className="flex items-center gap-2 mb-3">
          <div
            className={agent.status === 'working' || agent.status === 'claiming' ? 'status-pulse' : ''}
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: getStatusColor(agent.status)
            }}
          />
          <span style={{ fontSize: '12px', color: 'var(--text-primary)', textTransform: 'capitalize' }}>
            {agent.status}
          </span>
        </div>

        {/* Sandbox ID */}
        {agent.sandboxId && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
              Sandbox ID
            </div>
            <div style={{ color: 'var(--text-primary)', fontSize: '11px', fontFamily: 'monospace' }}>
              {agent.sandboxId}
            </div>
          </div>
        )}

        {/* Current Task */}
        {agent.currentTask && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
              Current Task
            </div>
            <div style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
              {agent.currentTask}
            </div>
          </div>
        )}

        {/* Started At */}
        {agent.startedAt && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px' }}>
              Started
            </div>
            <div style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
              {new Date(agent.startedAt).toLocaleString()}
            </div>
          </div>
        )}

        {/* Error */}
        {agent.error && (
          <div style={{ marginBottom: '12px' }}>
            <div style={{ fontSize: '11px', color: 'var(--accent-red)', marginBottom: '4px' }}>
              Error
            </div>
            <div style={{ color: 'var(--accent-red)', fontSize: '12px' }}>
              {agent.error}
            </div>
          </div>
        )}

        {/* Stop button */}
        {agent.status !== 'stopping' && agent.status !== 'error' && (
          <button
            onClick={handleStopAgent}
            className="w-full mt-4 transition-colors cursor-pointer"
            style={{
              background: 'transparent',
              color: 'var(--accent-red)',
              border: '1px solid var(--accent-red)',
              borderRadius: '4px',
              padding: '6px 12px',
              fontSize: '12px'
            }}
          >
            Stop Agent
          </button>
        )}
      </div>
    </div>
  )
}

export const VerticalTabs: React.FC = () => {
  const verticalTabs = useAppStore(state => state.verticalTabs)
  const removeVerticalTab = useAppStore(state => state.removeVerticalTab)

  if (verticalTabs.length === 0) return null

  return (
    <>
      {verticalTabs.map(tab => {
        const props = {
          key: tab.id,
          tab,
          onClose: () => removeVerticalTab(tab.id)
        }

        switch (tab.type) {
          case 'task':
            return <TaskVerticalTab {...props} />
          case 'agent':
            return <AgentVerticalTab {...props} />
          default:
            return null
        }
      })}
    </>
  )
}
