'use client'

import React from 'react'
import { useAppStore } from '@/stores/app-store'

export const TabBar: React.FC = () => {
  const tabs = useAppStore(state => state.tabs)
  const activeTabId = useAppStore(state => state.activeTabId)
  const setActiveTab = useAppStore(state => state.setActiveTab)
  const removeTab = useAppStore(state => state.removeTab)

  return (
    <div
      className="flex overflow-x-auto flex-shrink-0"
      style={{
        background: 'var(--bg-secondary)',
        paddingTop: '3px'
      }}
    >
      {tabs.map((tab, index) => {
        const isActive = tab.id === activeTabId
        const isFirst = index === 0

        return (
          <div
            key={tab.id}
            className="relative"
            style={{ marginLeft: isFirst ? '10px' : '0' }}
          >
            <button
              onClick={() => setActiveTab(tab.id)}
              className="flex items-center gap-2 border-none cursor-pointer transition-colors"
              style={{
                padding: tab.type === 'home' ? '6px 14px' : '6px 6px 6px 14px',
                fontSize: '12px',
                background: isActive ? 'var(--bg-primary)' : 'var(--bg-secondary)',
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                borderRadius: isActive ? '10px 10px 0 0' : '0',
                zIndex: isActive ? 1 : 0,
                position: 'relative'
              }}
            >
              <span>{tab.title}</span>

              {/* Close button for repo tabs */}
              {tab.type === 'repo' && (
                <span
                  onClick={(e) => {
                    e.stopPropagation()
                    removeTab(tab.id)
                  }}
                  className="hover:bg-[#555555] rounded transition-colors cursor-pointer"
                  style={{
                    fontSize: '14px',
                    color: 'var(--text-secondary)',
                    padding: '0px 2px',
                    lineHeight: 1
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.color = 'var(--text-white)'
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = 'var(--text-secondary)'
                  }}
                >
                  ×
                </span>
              )}

              {/* Inverted corners for active tab */}
              {isActive && (
                <>
                  {/* Left corner */}
                  <span
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      left: '-10px',
                      width: '10px',
                      height: '10px',
                      overflow: 'hidden',
                      pointerEvents: 'none'
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        width: '100%',
                        height: '100%',
                        borderBottomRightRadius: '10px',
                        boxShadow: '0 0 0 20px var(--bg-primary)'
                      }}
                    />
                  </span>
                  {/* Right corner */}
                  <span
                    style={{
                      position: 'absolute',
                      bottom: 0,
                      right: '-10px',
                      width: '10px',
                      height: '10px',
                      overflow: 'hidden',
                      pointerEvents: 'none'
                    }}
                  >
                    <span
                      style={{
                        display: 'block',
                        width: '100%',
                        height: '100%',
                        borderBottomLeftRadius: '10px',
                        boxShadow: '0 0 0 20px var(--bg-primary)'
                      }}
                    />
                  </span>
                </>
              )}
            </button>
          </div>
        )
      })}
    </div>
  )
}
