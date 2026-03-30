'use client'

import React, { useState, useEffect } from 'react'
import { useAppStore } from '@/stores/app-store'
import type { TaskItem, AgentState, SidebarPanel } from '@/lib/types'
import { CheckIcon, CircleIcon, EmptyCircleIcon } from './icons'

// Utility functions
function relativeTime(date: Date | null): string {
  if (!date) return 'N/A'
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffMins < 1) return 'now'
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  return `${diffDays}d ago`
}

// Base panel wrapper
interface PanelWrapperProps {
  title: string
  children: React.ReactNode
}

const PanelWrapper: React.FC<PanelWrapperProps> = ({ title, children }) => (
  <div
    className="relative flex flex-col overflow-hidden flex-shrink-0"
    style={{
      width: '240px',
      background: 'var(--bg-primary)'
    }}
  >
    {/* Divider line */}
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

    {/* Header */}
    <div
      style={{
        padding: '12px 16px 2px',
        fontSize: '13px',
        fontWeight: 'bold',
        color: 'var(--text-primary)',
        textTransform: 'capitalize'
      }}
    >
      {title}
    </div>

    {/* Content */}
    <div
      className="flex-1 overflow-y-auto"
      style={{ padding: '12px 16px' }}
    >
      {children}
    </div>
  </div>
)

// Panel stat component
interface PanelStatProps {
  label: string
  value: string | number
  valueColor?: string
}

const PanelStat: React.FC<PanelStatProps> = ({ label, value, valueColor }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px' }}>
    <span style={{ color: 'var(--text-secondary)' }}>{label}</span>
    <span style={{ color: valueColor || 'var(--text-primary)' }}>{value}</span>
  </div>
)

// Tasks Panel
const TasksPanel: React.FC = () => {
  const [showNewTask, setShowNewTask] = useState(false)
  const [newTaskPrompt, setNewTaskPrompt] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const taskItems = useAppStore(state => state.taskItems)
  const setTaskItems = useAppStore(state => state.setTaskItems)
  const addVerticalTab = useAppStore(state => state.addVerticalTab)

  // Fetch tasks on mount
  useEffect(() => {
    const fetchTasks = async () => {
      try {
        const res = await fetch('/api/v2/tasks')
        if (res.ok) {
          const data = await res.json()
          setTaskItems(data.tasks || [])
        }
      } catch (err) {
        console.error('Failed to fetch tasks:', err)
      } finally {
        setIsLoading(false)
      }
    }
    fetchTasks()
  }, [setTaskItems])

  const pendingTasks = taskItems.filter(t => t.status === 'pending' || t.status === 'draft')
  const inProgressTasks = taskItems.filter(t => t.status === 'in_progress' || t.status === 'claimed')
  const doneTasks = taskItems.filter(t => t.status === 'done')

  const handleCreateTask = async () => {
    if (!newTaskPrompt.trim()) return

    // Create task via V2 API
    await fetch('/api/v2/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: newTaskPrompt,
        mode: 'quick'
      })
    })

    // Refresh tasks
    const res = await fetch('/api/v2/tasks')
    const data = await res.json()
    setTaskItems(data.tasks || [])

    setNewTaskPrompt('')
    setShowNewTask(false)
  }

  const handleTaskClick = (task: TaskItem) => {
    addVerticalTab({
      id: `task-${task.id}`,
      type: 'task',
      itemId: task.id,
      title: task.title
    })
  }

  const getStatusIcon = (status: TaskItem['status']) => {
    switch (status) {
      case 'done':
        return <CheckIcon size={12} className="text-accent-green" />
      case 'in_progress':
      case 'claimed':
        return <CircleIcon size={12} className="text-accent-yellow" />
      default:
        return <EmptyCircleIcon size={12} className="text-text-secondary" />
    }
  }

  return (
    <PanelWrapper title="Tasks">
      {/* New task button/form */}
      {!showNewTask ? (
        <button
          onClick={() => setShowNewTask(true)}
          className="w-full mb-4 cursor-pointer transition-colors"
          style={{
            padding: '5px 10px',
            fontSize: '11px',
            background: 'transparent',
            color: 'var(--ui-button-primary)',
            border: '1px solid var(--ui-button-primary)',
            borderRadius: '3px',
            textAlign: 'center'
          }}
        >
          + New Task
        </button>
      ) : (
        <div className="mb-4">
          <input
            type="text"
            value={newTaskPrompt}
            onChange={(e) => setNewTaskPrompt(e.target.value)}
            placeholder="Describe the task..."
            className="w-full mb-2"
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--ui-input-border)',
              borderRadius: '4px',
              color: 'var(--text-primary)',
              fontSize: '12px',
              padding: '6px 8px',
              outline: 'none'
            }}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreateTask()
              if (e.key === 'Escape') setShowNewTask(false)
            }}
          />
          <div className="flex gap-2">
            <button
              onClick={handleCreateTask}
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
              Create
            </button>
            <button
              onClick={() => {
                setShowNewTask(false)
                setNewTaskPrompt('')
              }}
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
      )}

      {/* Task list */}
      <div className="flex flex-col gap-1">
        {isLoading ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
            Loading tasks...
          </div>
        ) : taskItems.length === 0 ? (
          <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
            No tasks yet
          </div>
        ) : (
          taskItems.map(task => (
            <div
              key={task.id}
              onClick={() => handleTaskClick(task)}
              className="flex items-center gap-2 cursor-pointer transition-colors rounded-lg hover:bg-bg-tertiary"
              style={{ padding: '4px 6px' }}
            >
              {getStatusIcon(task.status)}
              <span
                style={{
                  fontSize: '12px',
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
              >
                {task.title}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Stats */}
      <div className="mt-4 flex flex-col gap-1">
        <PanelStat label="Pending" value={pendingTasks.length} />
        <PanelStat label="In Progress" value={inProgressTasks.length} />
        <PanelStat label="Done" value={doneTasks.length} valueColor="var(--accent-green)" />
      </div>
    </PanelWrapper>
  )
}

// Agents Panel
const AgentsPanel: React.FC = () => {
  const [isStarting, setIsStarting] = useState(false)
  const [showAddForm, setShowAddForm] = useState(false)
  const [agentCount, setAgentCount] = useState(1)
  const [isLoading, setIsLoading] = useState(true)
  const agents = useAppStore(state => state.agents)
  const setAgents = useAppStore(state => state.setAgents)
  const selectedAgentId = useAppStore(state => state.selectedAgentId)
  const selectAgent = useAppStore(state => state.selectAgent)
  const addVerticalTab = useAppStore(state => state.addVerticalTab)

  // Fetch agents on mount and periodically
  useEffect(() => {
    const fetchAgents = async () => {
      try {
        const res = await fetch('/api/agents')
        if (res.ok) {
          const data = await res.json()
          // Map the API response to the expected format
          const mappedAgents = (data.agents || []).map((a: any) => ({
            id: a.agentId,
            sandboxId: a.sandboxId,
            status: a.status,
            currentTask: a.currentTask,
            pid: null,
            startedAt: a.lastUpdate ? new Date(a.lastUpdate) : null,
            error: a.error
          }))
          setAgents(mappedAgents)
        }
      } catch (err) {
        console.error('Failed to fetch agents:', err)
      } finally {
        setIsLoading(false)
      }
    }

    fetchAgents()
    // Poll every 3 seconds for updates
    const interval = setInterval(fetchAgents, 3000)
    return () => clearInterval(interval)
  }, [setAgents])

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

  const handleAgentClick = (agent: AgentState) => {
    // Toggle selection - clicking same agent deselects
    if (selectedAgentId === agent.id) {
      selectAgent(null)
    } else {
      // Select agent to show terminal view in main content
      selectAgent(agent.id)
      // Also add vertical tab for agent details
      addVerticalTab({
        id: `agent-${agent.id}`,
        type: 'agent',
        itemId: String(agent.id),
        title: `Agent ${agent.id}`
      })
    }
  }

  const handleStartAgents = async () => {
    setIsStarting(true)
    try {
      await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: agentCount })
      })
      setShowAddForm(false)
      setAgentCount(1)
    } catch (error) {
      console.error('Failed to start agents:', error)
    } finally {
      setIsStarting(false)
    }
  }

  return (
    <PanelWrapper title="Agents">
      {/* Add agent button/form */}
      {!showAddForm ? (
        <button
          onClick={() => setShowAddForm(true)}
          className="w-full mb-4 cursor-pointer transition-colors"
          style={{
            padding: '5px 10px',
            fontSize: '11px',
            background: 'transparent',
            color: 'var(--ui-button-primary)',
            border: '1px solid var(--ui-button-primary)',
            borderRadius: '3px',
            textAlign: 'center'
          }}
        >
          + Add Agents
        </button>
      ) : (
        <div className="mb-4 p-3 rounded-lg" style={{ background: 'var(--bg-secondary)' }}>
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)', marginBottom: '8px' }}>
            How many agents to start?
          </div>
          <div className="flex items-center gap-2 mb-3">
            {[1, 2, 3, 5].map(num => (
              <button
                key={num}
                onClick={() => setAgentCount(num)}
                style={{
                  width: '32px',
                  height: '28px',
                  fontSize: '12px',
                  background: agentCount === num ? 'var(--ui-button-primary)' : 'transparent',
                  color: agentCount === num ? 'white' : 'var(--text-secondary)',
                  border: `1px solid ${agentCount === num ? 'var(--ui-button-primary)' : 'var(--ui-input-border)'}`,
                  borderRadius: '4px',
                  cursor: 'pointer'
                }}
              >
                {num}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button
              onClick={handleStartAgents}
              disabled={isStarting}
              style={{
                flex: 1,
                padding: '6px 8px',
                fontSize: '11px',
                background: 'var(--ui-button-primary)',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: isStarting ? 'not-allowed' : 'pointer',
                opacity: isStarting ? 0.7 : 1
              }}
            >
              {isStarting ? 'Starting...' : `Start ${agentCount} Agent${agentCount > 1 ? 's' : ''}`}
            </button>
            <button
              onClick={() => {
                setShowAddForm(false)
                setAgentCount(1)
              }}
              style={{
                padding: '6px 8px',
                fontSize: '11px',
                background: 'transparent',
                color: 'var(--text-muted)',
                border: '1px solid var(--ui-input-border)',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {agents.map(agent => {
          const isSelected = selectedAgentId === agent.id
          return (
            <div
              key={agent.id}
              onClick={() => handleAgentClick(agent)}
              className="cursor-pointer transition-colors rounded-lg"
              style={{
                padding: '4px 6px',
                background: isSelected ? 'var(--bg-tertiary)' : 'transparent',
                borderLeft: isSelected ? '2px solid var(--ui-button-primary)' : '2px solid transparent'
              }}
              onMouseEnter={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.background = 'var(--bg-hover)'
                }
              }}
              onMouseLeave={(e) => {
                if (!isSelected) {
                  e.currentTarget.style.background = 'transparent'
                }
              }}
            >
              <div className="flex items-center gap-2">
                <div
                  className={agent.status === 'working' || agent.status === 'claiming' ? 'status-pulse' : ''}
                  style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: getStatusColor(agent.status)
                  }}
                />
                <span style={{ fontSize: '12px', color: 'var(--text-primary)' }}>
                  Agent {agent.id}
                </span>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: 'auto' }}>
                  {agent.status}
                </span>
              </div>
              {agent.currentTask && (
                <div
                  style={{
                    fontSize: '11px',
                    color: 'var(--text-secondary)',
                    paddingLeft: '12px',
                    marginTop: '2px',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {agent.currentTask}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {agents.length === 0 && (
        <div style={{ color: 'var(--text-muted)', fontSize: '11px', marginTop: '8px' }}>
          {isLoading ? 'Loading agents...' : 'No agents running'}
        </div>
      )}

      {/* Stats */}
      {agents.length > 0 && (
        <div className="mt-4 flex flex-col gap-1">
          <PanelStat label="Total" value={agents.length} />
          <PanelStat
            label="Working"
            value={agents.filter(a => a.status === 'working' || a.status === 'claiming').length}
            valueColor="var(--accent-green)"
          />
          <PanelStat
            label="Idle"
            value={agents.filter(a => a.status === 'idle' || a.status === 'completed').length}
          />
        </div>
      )}
    </PanelWrapper>
  )
}

// Tests Panel (placeholder - no real test data)
const TestsPanel: React.FC = () => {
  return (
    <PanelWrapper title="Tests">
      <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
        No test results available
      </div>
    </PanelWrapper>
  )
}

// Analytics Panel
const AnalyticsPanel: React.FC = () => {
  const agents = useAppStore(state => state.agents)
  const taskItems = useAppStore(state => state.taskItems)

  return (
    <PanelWrapper title="Analytics">
      <div className="flex flex-col gap-3">
        <div className="p-1">
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Total Tasks</div>
          <div style={{ fontSize: '14px', color: 'var(--text-primary)' }}>{taskItems.length}</div>
        </div>

        <div className="p-1">
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Completed Tasks</div>
          <div style={{ fontSize: '14px', color: 'var(--accent-green)' }}>
            {taskItems.filter(t => t.status === 'done').length}
          </div>
        </div>

        <div className="p-1">
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Active Agents</div>
          <div style={{ fontSize: '14px', color: 'var(--text-primary)' }}>{agents.length}</div>
        </div>

        <div className="p-1">
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Working Agents</div>
          <div style={{ fontSize: '14px', color: 'var(--accent-blue)' }}>
            {agents.filter(a => a.status === 'working' || a.status === 'claiming').length}
          </div>
        </div>
      </div>
    </PanelWrapper>
  )
}


// Project Panel
const ProjectPanel: React.FC = () => {
  const activeTabId = useAppStore(state => state.activeTabId)
  const tabs = useAppStore(state => state.tabs)
  const repositories = useAppStore(state => state.repositories)

  const activeTab = tabs.find(t => t.id === activeTabId)
  const repo = activeTab?.repoId
    ? repositories.find(r => r.id === activeTab.repoId)
    : null

  return (
    <PanelWrapper title="Project">
      {repo ? (
        <div className="flex flex-col gap-3">
          <div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '12px', marginBottom: '4px' }}>
              Repository
            </div>
            <div style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
              {repo.full_name}
            </div>
          </div>

          <div>
            <div style={{ color: 'var(--text-secondary)', fontSize: '12px', marginBottom: '4px' }}>
              Description
            </div>
            <div style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
              {repo.description}
            </div>
          </div>
        </div>
      ) : (
        <div style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
          No repository selected
        </div>
      )}
    </PanelWrapper>
  )
}

// Settings Panel
const SettingsPanel: React.FC = () => {
  const settings = [
    { label: 'Theme', value: 'Dark' },
    { label: 'Font Size', value: '12px' },
    { label: 'Notifications', value: 'On' }
  ]

  return (
    <PanelWrapper title="Settings">
      <div className="flex flex-col gap-3">
        {settings.map(item => (
          <div key={item.label}>
            <div style={{ color: 'var(--text-secondary)', fontSize: '12px', marginBottom: '4px' }}>
              {item.label}
            </div>
            <div style={{ color: 'var(--text-primary)', fontSize: '12px' }}>
              {item.value}
            </div>
          </div>
        ))}
      </div>
    </PanelWrapper>
  )
}

// Profile Panel
const ProfilePanel: React.FC = () => {
  return (
    <PanelWrapper title="Profile">
      <div className="flex items-center gap-3 mb-4">
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: 'var(--accent-blue)',
            color: 'var(--bg-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '14px',
            fontWeight: 'bold'
          }}
        >
          U
        </div>
        <div>
          <div style={{ color: 'var(--text-primary)', fontWeight: 'bold' }}>
            User
          </div>
        </div>
      </div>

      <button
        className="w-full transition-colors cursor-pointer"
        style={{
          background: 'transparent',
          color: 'var(--accent-red)',
          border: '1px solid var(--accent-red)',
          borderRadius: '4px',
          padding: '6px 12px',
          fontSize: '12px'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'var(--accent-red)'
          e.currentTarget.style.color = 'var(--text-white)'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent'
          e.currentTarget.style.color = 'var(--accent-red)'
        }}
      >
        Sign Out
      </button>
    </PanelWrapper>
  )
}

// Main Detail Panel component
export const DetailPanel: React.FC = () => {
  const sidebarPanel = useAppStore(state => state.sidebarPanel)

  if (!sidebarPanel) return null

  switch (sidebarPanel) {
    case 'tasks':
      return <TasksPanel />
    case 'agents':
      return <AgentsPanel />
    case 'tests':
      return <TestsPanel />
    case 'analytics':
      return <AnalyticsPanel />
    case 'project':
      return <ProjectPanel />
    case 'settings':
      return <SettingsPanel />
    case 'profile':
      return <ProfilePanel />
    default:
      return null
  }
}
