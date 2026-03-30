'use client'

import React from 'react'
import { TabBar } from '@/components/tab-bar'
import { IconRail } from '@/components/icon-rail'
import { DetailPanel } from '@/components/detail-panel'
import { ActivityFeed } from '@/components/activity-feed'

export default function ActivityPage() {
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
        <ActivityFeed />
      </div>
    </div>
  )
}
