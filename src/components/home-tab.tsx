'use client'

import React from 'react'
import { useAppStore } from '@/stores/app-store'
import type { Repository } from '@/lib/types'

interface RepoCardProps {
  repo: Repository
  onConnect: () => void
}

const RepoCard: React.FC<RepoCardProps> = ({ repo, onConnect }) => {
  return (
    <div
      className="flex items-center justify-between gap-3"
      style={{
        padding: '12px 16px',
        borderRadius: '4px',
        border: '1px solid var(--ui-border-light)'
      }}
    >
      <div className="flex-1 min-w-0">
        <div
          style={{
            fontSize: '14px',
            color: 'var(--text-primary)'
          }}
        >
          {repo.full_name}
        </div>
        <div
          style={{
            fontSize: '12px',
            color: 'var(--text-muted)',
            marginTop: '2px'
          }}
        >
          {repo.description}
        </div>
      </div>

      <button
        onClick={onConnect}
        className="cursor-pointer transition-colors flex-shrink-0"
        style={{
          padding: '4px 12px',
          fontSize: '12px',
          borderRadius: '4px',
          background: 'transparent',
          color: repo.connected ? 'var(--accent-green)' : 'var(--accent-blue)',
          border: `1px solid ${repo.connected ? 'rgba(152,195,121,0.3)' : 'rgba(97,175,239,0.3)'}`
        }}
      >
        {repo.connected ? 'Connected' : 'Connect'}
      </button>
    </div>
  )
}

interface HomeTabProps {
  sidebarWidth: number
}

export const HomeTab: React.FC<HomeTabProps> = ({ sidebarWidth }) => {
  const repositories = useAppStore(state => state.repositories)
  const connectRepository = useAppStore(state => state.connectRepository)

  return (
    <div
      className="flex-1 flex justify-center items-start pt-16"
      style={{
        paddingLeft: sidebarWidth > 0 ? '0' : '0'
      }}
    >
      <div style={{ width: '480px' }}>
        <div
          style={{
            color: 'var(--text-muted)',
            fontSize: '12px',
            marginBottom: '24px'
          }}
        >
          Select a repository to connect to.
        </div>

        <div className="flex flex-col gap-3">
          {repositories.map(repo => (
            <RepoCard
              key={repo.id}
              repo={repo}
              onConnect={() => connectRepository(repo.id)}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
