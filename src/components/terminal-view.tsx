'use client'

import { useEffect, useRef, useState, useCallback } from 'react'
import { useAppStore } from '@/stores/app-store'
import { useSocket } from '@/hooks/use-socket'

interface TerminalViewProps {
  selectedAgentId: number | null
}

export function TerminalView({ selectedAgentId }: TerminalViewProps) {
  const terminalContainerRef = useRef<HTMLDivElement | null>(null)
  const xtermRef = useRef<any>(null)
  const fitAddonRef = useRef<any>(null)
  const [inputValue, setInputValue] = useState('')
  const [isTerminalReady, setIsTerminalReady] = useState(false)

  const agents = useAppStore(state => state.agents)
  const terminalOutputs = useAppStore(state => state.terminalOutputs)
  const { sendAgentInput } = useSocket()
  const lastOutputLengthRef = useRef(0)

  const selectedAgent = selectedAgentId ? agents.find(a => a.id === selectedAgentId) : null
  const output = selectedAgentId ? (terminalOutputs.get(selectedAgentId) || '') : ''

  // Callback ref to initialize terminal when DOM element is available
  const terminalRef = useCallback((node: HTMLDivElement | null) => {
    if (!node || xtermRef.current) return

    terminalContainerRef.current = node
    console.log('[TerminalView] Terminal container mounted, initializing xterm')

    // Dynamic import to avoid SSR issues
    const initTerminal = async () => {
      try {
        const { Terminal } = await import('xterm')
        const { FitAddon } = await import('xterm-addon-fit')
        // @ts-ignore - CSS import
        await import('xterm/css/xterm.css')

        // Theme matching the app's color scheme from globals.css
        const terminal = new Terminal({
          theme: {
            background: '#1e1e1e',      // --bg-primary
            foreground: '#cccccc',      // --text-primary
            cursor: '#cccccc',
            cursorAccent: '#1e1e1e',
            selectionBackground: '#3a3a3a',  // --bg-tertiary
            black: '#1e1e1e',
            red: '#e06c75',             // --accent-red
            green: '#98c379',           // --accent-green
            yellow: '#e5c07b',          // --accent-yellow
            blue: '#61afef',            // --accent-blue
            magenta: '#c678dd',
            cyan: '#56b6c2',
            white: '#cccccc',
            brightBlack: '#555555',     // --text-muted
            brightRed: '#e06c75',
            brightGreen: '#98c379',
            brightYellow: '#e5c07b',
            brightBlue: '#61afef',
            brightMagenta: '#c678dd',
            brightCyan: '#56b6c2',
            brightWhite: '#ffffff',
          },
          fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace',
          fontSize: 12,
          lineHeight: 1.5,
          cursorBlink: true,
          convertEol: true,
          scrollback: 10000,
        })

        const fitAddon = new FitAddon()
        terminal.loadAddon(fitAddon)

        terminal.open(node)
        fitAddon.fit()

        xtermRef.current = terminal
        fitAddonRef.current = fitAddon
        console.log('[TerminalView] Terminal opened, setting ready=true')
        setIsTerminalReady(true)
      } catch (error) {
        console.error('[TerminalView] Error initializing terminal:', error)
      }
    }

    initTerminal()
  }, [])

  // Handle window resize
  useEffect(() => {
    const handleResize = () => {
      if (fitAddonRef.current) {
        fitAddonRef.current.fit()
      }
    }
    window.addEventListener('resize', handleResize)

    return () => {
      window.removeEventListener('resize', handleResize)
    }
  }, [])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (xtermRef.current) {
        xtermRef.current.dispose()
        xtermRef.current = null
      }
    }
  }, [])

  // Write new output to terminal
  useEffect(() => {
    console.log(`[TerminalView] Output effect - ready: ${isTerminalReady}, output length: ${output.length}, last: ${lastOutputLengthRef.current}`)
    if (!xtermRef.current || !isTerminalReady) return

    // Only write new content
    if (output.length > lastOutputLengthRef.current) {
      const newContent = output.slice(lastOutputLengthRef.current)
      console.log(`[TerminalView] Writing ${newContent.length} new chars to terminal`)
      xtermRef.current.write(newContent)
      lastOutputLengthRef.current = output.length
    }
  }, [output, isTerminalReady])

  // Clear terminal when agent changes
  useEffect(() => {
    if (xtermRef.current && isTerminalReady) {
      xtermRef.current.clear()
      lastOutputLengthRef.current = 0
      // Write existing output for new agent
      if (output) {
        xtermRef.current.write(output)
        lastOutputLengthRef.current = output.length
      }
    }
  }, [selectedAgentId, isTerminalReady])

  const handleSendInput = () => {
    if (!selectedAgent || !inputValue.trim()) return
    sendAgentInput(selectedAgent.id, inputValue + '\n')
    setInputValue('')
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendInput()
    }
  }

  const getStatusColor = (status: string) => {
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

  return (
    <div className="flex-1 flex flex-col relative" style={{ background: 'var(--bg-primary)' }}>
      {/* Agent info bar - only show when agent selected */}
      {selectedAgent && (
        <div
          className="flex items-center justify-between px-4 py-2"
          style={{
            background: 'var(--bg-secondary)',
            borderBottom: '1px solid var(--ui-border)'
          }}
        >
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div
                className={selectedAgent.status === 'working' || selectedAgent.status === 'claiming' ? 'status-pulse' : ''}
                style={{
                  width: '8px',
                  height: '8px',
                  borderRadius: '50%',
                  background: getStatusColor(selectedAgent.status)
                }}
              />
              <span style={{ color: 'var(--text-primary)', fontWeight: 500, fontSize: '13px' }}>
                Agent {selectedAgent.id}
              </span>
            </div>
            <span
              style={{
                padding: '2px 8px',
                fontSize: '11px',
                borderRadius: '4px',
                background: 'var(--bg-tertiary)',
                color: 'var(--text-secondary)',
                textTransform: 'capitalize'
              }}
            >
              {selectedAgent.status}
            </span>
            {selectedAgent.currentTask && (
              <span style={{ color: 'var(--text-secondary)', fontSize: '12px' }}>
                Working on: <span style={{ color: 'var(--text-primary)' }}>{selectedAgent.currentTask}</span>
              </span>
            )}
          </div>
        </div>
      )}

      {/* Terminal container - ALWAYS rendered to keep ref attached */}
      <div
        className={`flex-1 p-2 ${!selectedAgent ? 'invisible' : ''}`}
        style={{ background: 'var(--bg-primary)' }}
        ref={terminalRef}
      />

      {/* No agent selected overlay */}
      {!selectedAgent && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ color: 'var(--text-muted)' }}
        >
          <div className="text-center">
            <p style={{ fontSize: '14px', marginBottom: '8px' }}>No agent selected</p>
            <p style={{ fontSize: '12px' }}>Select an agent from the sidebar to view logs</p>
          </div>
        </div>
      )}

      {/* Input bar - only show when agent selected */}
      {selectedAgent && (
        <div
          className="flex items-center gap-2 p-3"
          style={{
            background: 'var(--bg-secondary)',
            borderTop: '1px solid var(--ui-border)'
          }}
        >
          <input
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Send input to agent..."
            style={{
              flex: 1,
              padding: '8px 12px',
              background: 'var(--bg-primary)',
              border: '1px solid var(--ui-input-border)',
              borderRadius: '6px',
              color: 'var(--text-primary)',
              fontSize: '12px',
              outline: 'none'
            }}
          />
          <button
            onClick={handleSendInput}
            style={{
              padding: '8px 16px',
              background: 'var(--ui-button-primary)',
              color: 'var(--text-white)',
              border: 'none',
              borderRadius: '6px',
              fontSize: '12px',
              cursor: 'pointer'
            }}
          >
            Send
          </button>
        </div>
      )}
    </div>
  )
}
