'use client'

import React from 'react'
import { useAppStore } from '@/stores/app-store'
import { TabBar } from '@/components/tab-bar'
import { IconRail } from '@/components/icon-rail'
import { DetailPanel } from '@/components/detail-panel'
import { HomeTab } from '@/components/home-tab'
import { RepoChat } from '@/components/repo-chat'
import { VerticalTabs } from '@/components/vertical-tabs'
import { TerminalView } from '@/components/terminal-view'

export default function Dashboard() {
  const activeTabId = useAppStore(state => state.activeTabId)
  const tabs = useAppStore(state => state.tabs)
  const sidebarPanel = useAppStore(state => state.sidebarPanel)
  const selectedAgentId = useAppStore(state => state.selectedAgentId)

  const activeTab = tabs.find(t => t.id === activeTabId)

  // Calculate sidebar width for layout offset
  const sidebarWidth = 48 + (sidebarPanel ? 240 : 0)

  // Render main content based on active tab or selected agent
  const renderContent = () => {
    // If an agent is selected (from sidebar), show terminal view
    if (selectedAgentId !== null) {
      return (
        <>
          <VerticalTabs />
          <TerminalView selectedAgentId={selectedAgentId} />
        </>
      )
    }

    if (!activeTab) return null

    if (activeTab.type === 'home') {
      return <HomeTab sidebarWidth={sidebarWidth} />
    }

    if (activeTab.type === 'repo' && activeTab.repoId) {
      return (
        <>
          <VerticalTabs />
          <RepoChat repoId={activeTab.repoId} />
        </>
      )
    }

    return null
  }

  return (
    <div className="h-screen flex flex-col" style={{ background: 'var(--bg-primary)' }}>
      {/* Tab Bar */}
      <TabBar />

      {/* Body */}
      <div className="flex-1 flex min-h-0">
        {/* Icon Rail */}
        <IconRail />

        {/* Detail Panel */}
        <DetailPanel />

        {/* Main Content */}
        <div className="flex-1 flex min-w-0 overflow-hidden">
          {renderContent()}
        </div>
      </div>
    </div>
  )
}
