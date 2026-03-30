'use client'

import React from 'react'
import { useAppStore } from '@/stores/app-store'
import type { SidebarPanel } from '@/lib/types'
import {
  TasksIcon,
  ActivityIcon,
  AgentsIcon,
  TestsIcon,
  AnalyticsIcon,
  ProjectIcon,
  SettingsIcon
} from './icons'

interface IconButtonProps {
  icon: React.ReactNode
  panel: SidebarPanel
  isActive: boolean
  onClick: () => void
}

const IconButton: React.FC<IconButtonProps> = ({ icon, isActive, onClick }) => (
  <button
    onClick={onClick}
    className="border-none cursor-pointer transition-colors flex items-center justify-center"
    style={{
      width: '40px',
      height: '40px',
      borderRadius: '6px',
      background: isActive ? 'var(--bg-tertiary)' : 'transparent',
      color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)'
    }}
    onMouseEnter={(e) => {
      if (!isActive) {
        e.currentTarget.style.background = 'var(--bg-hover)'
        e.currentTarget.style.color = 'var(--text-primary)'
      }
    }}
    onMouseLeave={(e) => {
      if (!isActive) {
        e.currentTarget.style.background = 'transparent'
        e.currentTarget.style.color = 'var(--text-secondary)'
      }
    }}
  >
    {icon}
  </button>
)

interface UserAvatarProps {
  initials: string
  onClick: () => void
  isActive: boolean
}

const UserAvatar: React.FC<UserAvatarProps> = ({ initials, onClick, isActive }) => (
  <button
    onClick={onClick}
    className="border-none cursor-pointer flex items-center justify-center font-bold"
    style={{
      width: '28px',
      height: '28px',
      borderRadius: '50%',
      background: 'var(--accent-blue)',
      color: 'var(--bg-primary)',
      fontSize: '12px',
      outline: isActive ? '2px solid var(--accent-blue)' : 'none',
      outlineOffset: '2px'
    }}
  >
    {initials}
  </button>
)

export const IconRail: React.FC = () => {
  const sidebarPanel = useAppStore(state => state.sidebarPanel)
  const toggleSidebarPanel = useAppStore(state => state.toggleSidebarPanel)

  const topItems: { icon: React.ReactNode; panel: SidebarPanel }[] = [
    { icon: <TasksIcon />, panel: 'tasks' },
    { icon: <ActivityIcon />, panel: 'activity' },
    { icon: <AgentsIcon />, panel: 'agents' },
    { icon: <TestsIcon />, panel: 'tests' },
    { icon: <AnalyticsIcon />, panel: 'analytics' },
    { icon: <ProjectIcon />, panel: 'project' }
  ]

  return (
    <div
      className="relative flex flex-col items-center flex-shrink-0"
      style={{
        width: '48px',
        background: 'var(--bg-primary)',
        paddingTop: '8px',
        gap: '4px'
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

      {/* Top icons */}
      {topItems.map((item) => (
        <IconButton
          key={item.panel}
          icon={item.icon}
          panel={item.panel}
          isActive={sidebarPanel === item.panel}
          onClick={() => toggleSidebarPanel(item.panel)}
        />
      ))}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Settings */}
      <IconButton
        icon={<SettingsIcon />}
        panel="settings"
        isActive={sidebarPanel === 'settings'}
        onClick={() => toggleSidebarPanel('settings')}
      />

      {/* User Avatar */}
      <div style={{ marginBottom: '12px', marginTop: '4px' }}>
        <UserAvatar
          initials="KF"
          isActive={sidebarPanel === 'profile'}
          onClick={() => toggleSidebarPanel('profile')}
        />
      </div>
    </div>
  )
}
