'use client'

import React from 'react'

// ActivityEntry type defined locally since it's specific to this component
interface ActivityEntry {
  id: string
  event_type: string
  detail: string
  created_at: string
}

function relativeTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffSecs = Math.floor(diffMs / 1000)
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffSecs < 60) return `${diffSecs}s ago`
  if (diffMins < 60) return `${diffMins}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  return `${diffDays}d ago`
}

function absoluteTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString()
}

function getEventColor(eventType: string): string {
  const type = eventType.toLowerCase()

  if (type.includes('complete') || type.includes('pass')) {
    return 'var(--status-complete)'
  }
  if (type.includes('claim') || type.includes('start') || type.includes('assign')) {
    return 'var(--status-in-progress)'
  }
  if (type.includes('fail') || type.includes('error')) {
    return 'var(--status-failed)'
  }
  if (type.includes('status') || type.includes('update') || type.includes('progress')) {
    return 'var(--accent-yellow)'
  }
  return 'var(--status-todo)'
}

interface ActivityEntryRowProps {
  entry: ActivityEntry
}

const ActivityEntryRow: React.FC<ActivityEntryRowProps> = ({ entry }) => {
  return (
    <div
      className="flex items-start gap-3 transition-colors rounded-lg"
      style={{ padding: '12px 16px' }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = 'rgba(17, 24, 39, 0.5)'
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = 'transparent'
      }}
    >
      {/* Event dot */}
      <div
        style={{
          width: '10px',
          height: '10px',
          borderRadius: '50%',
          background: getEventColor(entry.event_type),
          flexShrink: 0,
          marginTop: '4px'
        }}
      />

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div style={{ fontSize: '14px', color: '#d1d5db' }}>
          {entry.detail}
        </div>
        <div
          style={{
            fontSize: '12px',
            color: '#4b5563',
            fontFamily: 'monospace',
            marginTop: '2px'
          }}
        >
          {entry.event_type}
        </div>
      </div>

      {/* Timestamp */}
      <div
        style={{
          fontSize: '12px',
          color: '#6b7280',
          fontFamily: 'monospace',
          flexShrink: 0
        }}
        title={absoluteTime(entry.created_at)}
      >
        {relativeTime(entry.created_at)}
      </div>
    </div>
  )
}

export const ActivityFeed: React.FC = () => {
  // Placeholder empty activity log - can be connected to real data source later
  const activityLog: ActivityEntry[] = []

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden" style={{ background: 'var(--bg-primary)' }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 style={{ fontSize: '20px', fontWeight: 600, color: 'white', margin: 0 }}>
          Activity Feed
        </h1>
        <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
          {activityLog.length} event{activityLog.length !== 1 ? 's' : ''}
        </div>
      </div>

      {/* Activity list */}
      <div className="flex-1 overflow-y-auto">
        {activityLog.length > 0 ? (
          <div className="flex flex-col">
            {activityLog.map(entry => (
              <ActivityEntryRow key={entry.id} entry={entry} />
            ))}
          </div>
        ) : (
          <div
            className="flex flex-col items-center justify-center py-16"
            style={{ color: 'var(--text-secondary)', fontSize: '14px' }}
          >
            No activity yet...
          </div>
        )}
      </div>
    </div>
  )
}
