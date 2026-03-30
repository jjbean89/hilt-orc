'use client'

import React, { useState } from 'react'
import { useAppStore } from '@/stores/app-store'
import type { AgentState } from '@/lib/types'
import { AgentsIcon, StopIcon, PlusIcon } from './icons'

function relativeTime(date: Date | null): string {
  if (!date) return '—'
  const now = new Date()
  const diffMs = now.getTime() - new Date(date).getTime()
  const diffSecs = Math.floor(diffMs / 1000)
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)

  if (diffSecs < 60) return `${diffSecs}s ago`
  if (diffMins < 60) return `${diffMins}m ago`
  return `${diffHours}h ago`
}

function uptime(startedAt: Date | null): string {
  if (!startedAt) return '—'
  const date = new Date(startedAt)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)

  if (diffHours > 0) {
    const mins = diffMins % 60
    return `${diffHours}h ${mins}m`
  }
  if (diffMins > 0) {
    return `${diffMins}m`
  }
  return `${Math.floor(diffMs / 1000)}s`
}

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

interface AgentRowProps {
  agent: AgentState
  onStop: () => void
}

const AgentRow: React.FC<AgentRowProps> = ({ agent, onStop }) => {
  return (
    <tr
      className="transition-colors"
      style={{ borderBottom: '1px solid rgba(31, 41, 55, 0.5)' }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(17, 24, 39, 0.5)'
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent'
      }}
    >
      {/* Agent ID */}
      <td style={{ padding: '12px 16px', fontSize: '14px', color: 'var(--text-primary)' }}>
        Agent {agent.id}
      </td>

      {/* Sandbox ID */}
      <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
        {agent.sandboxId || '—'}
      </td>

      {/* Status */}
      <td style={{ padding: '12px 16px' }}>
        <div className="flex items-center gap-2">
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
      </td>

      {/* Current Task */}
      <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-secondary)' }}>
        {agent.currentTask || '—'}
      </td>

      {/* Started */}
      <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
        {relativeTime(agent.startedAt)}
      </td>

      {/* Uptime */}
      <td style={{ padding: '12px 16px', fontSize: '12px', color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
        {uptime(agent.startedAt)}
      </td>

      {/* Actions */}
      <td style={{ padding: '12px 16px' }}>
        <div className="flex items-center gap-2">
          {agent.status !== 'stopping' && agent.status !== 'error' && (
            <button
              onClick={onStop}
              className="flex items-center gap-1 transition-colors"
              style={{
                padding: '4px 8px',
                fontSize: '11px',
                background: 'transparent',
                color: 'var(--accent-red)',
                border: '1px solid var(--accent-red)',
                borderRadius: '4px',
                cursor: 'pointer'
              }}
            >
              <StopIcon size={12} />
              Stop
            </button>
          )}
        </div>
      </td>
    </tr>
  )
}

const EmptyState: React.FC<{ onAddAgent: () => void }> = ({ onAddAgent }) => (
  <div className="flex flex-col items-center justify-center py-16">
    <div
      className="flex items-center justify-center mb-4"
      style={{
        width: '64px',
        height: '64px',
        background: '#111827',
        border: '1px solid #1f2937',
        borderRadius: '50%'
      }}
    >
      <AgentsIcon size={28} className="text-text-secondary" />
    </div>
    <p style={{ color: 'var(--text-secondary)', fontSize: '14px', marginBottom: '16px' }}>
      No agents running
    </p>
    <button
      onClick={onAddAgent}
      className="flex items-center gap-2 transition-colors"
      style={{
        padding: '8px 16px',
        fontSize: '14px',
        fontWeight: 500,
        color: 'white',
        background: '#2563eb',
        border: 'none',
        borderRadius: '8px',
        cursor: 'pointer'
      }}
    >
      <PlusIcon size={16} />
      Start Agent
    </button>
  </div>
)

export const AgentFleet: React.FC = () => {
  const [isStarting, setIsStarting] = useState(false)
  const [agentCount, setAgentCount] = useState(1)
  const agents = useAppStore(state => state.agents)

  const handleStartAgents = async () => {
    setIsStarting(true)
    try {
      await fetch('/api/agents', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ count: agentCount })
      })
    } catch (error) {
      console.error('Failed to start agents:', error)
    } finally {
      setIsStarting(false)
    }
  }

  const handleStopAgent = async (agentId: number) => {
    try {
      await fetch(`/api/agents/${agentId}`, { method: 'DELETE' })
    } catch (error) {
      console.error('Failed to stop agent:', error)
    }
  }

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 style={{ fontSize: '20px', fontWeight: 600, color: 'white', margin: 0 }}>
          Agent Fleet
        </h1>
        <div className="flex items-center gap-4">
          <span style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
            {agents.length} agent{agents.length !== 1 ? 's' : ''} running
          </span>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="10"
              value={agentCount}
              onChange={(e) => setAgentCount(Math.max(1, Math.min(10, parseInt(e.target.value) || 1)))}
              style={{
                width: '60px',
                padding: '6px 8px',
                fontSize: '14px',
                background: '#1f2937',
                border: '1px solid #374151',
                borderRadius: '6px',
                color: 'white',
                textAlign: 'center'
              }}
            />
            <button
              onClick={handleStartAgents}
              disabled={isStarting}
              className="flex items-center gap-2 transition-colors"
              style={{
                padding: '8px 16px',
                fontSize: '14px',
                fontWeight: 500,
                color: 'white',
                background: isStarting ? '#1f2937' : '#2563eb',
                border: 'none',
                borderRadius: '8px',
                cursor: isStarting ? 'not-allowed' : 'pointer',
                opacity: isStarting ? 0.7 : 1
              }}
            >
              <PlusIcon size={16} />
              {isStarting ? 'Starting...' : 'Start Agents'}
            </button>
          </div>
        </div>
      </div>

      {/* Table or Empty State */}
      {agents.length > 0 ? (
        <div className="flex-1 overflow-auto">
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th
                  style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #1f2937'
                  }}
                >
                  Agent
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #1f2937'
                  }}
                >
                  Sandbox
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #1f2937'
                  }}
                >
                  Status
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #1f2937'
                  }}
                >
                  Current Task
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #1f2937'
                  }}
                >
                  Started
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #1f2937'
                  }}
                >
                  Uptime
                </th>
                <th
                  style={{
                    padding: '12px 16px',
                    textAlign: 'left',
                    fontSize: '12px',
                    fontWeight: 500,
                    color: '#6b7280',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    borderBottom: '1px solid #1f2937'
                  }}
                >
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {agents.map(agent => (
                <AgentRow
                  key={agent.id}
                  agent={agent}
                  onStop={() => handleStopAgent(agent.id)}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState onAddAgent={handleStartAgents} />
      )}
    </div>
  )
}
