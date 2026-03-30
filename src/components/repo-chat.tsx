'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'

// ChatMessage type defined locally since it's specific to this component
interface ChatMessage {
  id: string
  role: 'user' | 'manager'
  content: string
  created_at: string
}

const PLACEHOLDER_PHRASES = [
  'Build with hilt',
  'Create with hilt',
  'Plan with hilt',
  'Build with hilt'
]

function formatTime(dateStr: string): string {
  const date = new Date(dateStr)
  return date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  })
}

interface RepoChatProps {
  repoId: string
}

export const RepoChat: React.FC<RepoChatProps> = ({ repoId }) => {
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [placeholder, setPlaceholder] = useState('')
  const [phraseIndex, setPhraseIndex] = useState(0)
  const [charIndex, setCharIndex] = useState(0)
  const [isDeleting, setIsDeleting] = useState(false)
  const [hasSentFirstMessage, setHasSentFirstMessage] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Typewriter effect
  useEffect(() => {
    if (hasSentFirstMessage) {
      setPlaceholder('')
      return
    }

    const currentPhrase = PLACEHOLDER_PHRASES[phraseIndex]

    const timeout = setTimeout(() => {
      if (!isDeleting) {
        // Typing
        if (charIndex < currentPhrase.length) {
          setPlaceholder(currentPhrase.slice(0, charIndex + 1))
          setCharIndex(charIndex + 1)
        } else {
          // Finished typing, pause then start deleting
          setTimeout(() => setIsDeleting(true), 1000)
        }
      } else {
        // Deleting
        if (charIndex > 0) {
          setPlaceholder(currentPhrase.slice(0, charIndex - 1))
          setCharIndex(charIndex - 1)
        } else {
          // Finished deleting, move to next phrase
          setIsDeleting(false)
          setPhraseIndex((phraseIndex + 1) % PLACEHOLDER_PHRASES.length)
        }
      }
    }, isDeleting ? 50 : 100 + Math.random() * 50)

    return () => clearTimeout(timeout)
  }, [charIndex, isDeleting, phraseIndex, hasSentFirstMessage])

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus()
  }, [repoId])

  const handleContainerClick = useCallback(() => {
    inputRef.current?.focus()
  }, [])

  const handleSend = () => {
    if (!input.trim()) return

    const userMessage: ChatMessage = {
      id: Date.now().toString(),
      role: 'user',
      content: input.trim(),
      created_at: new Date().toISOString()
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setHasSentFirstMessage(true)

    // Simulate manager response
    setTimeout(() => {
      const managerMessage: ChatMessage = {
        id: (Date.now() + 1).toString(),
        role: 'manager',
        content: `I'll help you with that. Let me analyze your request and coordinate the agents to work on: "${userMessage.content}"`,
        created_at: new Date().toISOString()
      }
      setMessages(prev => [...prev, managerMessage])
    }, 1000)
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div
      ref={containerRef}
      onClick={handleContainerClick}
      className="flex-1 flex flex-col overflow-y-auto cursor-text"
      style={{
        padding: '16px 20px 0 20px'
      }}
    >
      {/* Messages */}
      <div className="flex flex-col gap-3 flex-1">
        {messages.map(message => (
          <div key={message.id}>
            <div className="flex items-center gap-2 mb-1">
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 'bold',
                  color: message.role === 'user' ? 'var(--accent-blue)' : 'var(--accent-green)'
                }}
              >
                {message.role === 'user' ? 'you' : 'hilt'}
              </span>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                {formatTime(message.created_at)}
              </span>
            </div>
            <div
              style={{
                color: 'var(--text-primary)',
                fontSize: '14px',
                lineHeight: '1.6',
                whiteSpace: 'pre-wrap'
              }}
            >
              {message.content}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div
        className="sticky bottom-0"
        style={{
          background: 'var(--bg-primary)',
          paddingTop: '8px',
          paddingBottom: '16px'
        }}
      >
        {/* Gradient fade */}
        <div
          style={{
            position: 'absolute',
            top: '-4px',
            left: 0,
            right: 0,
            height: '4px',
            background: 'linear-gradient(to bottom, transparent, var(--bg-primary))'
          }}
        />

        <div className="flex items-center gap-2">
          {/* Prompt symbol */}
          <span
            style={{
              color: 'var(--ui-terminal-prompt)',
              fontSize: '14px'
            }}
          >
            ❯
          </span>

          {/* Input field */}
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="flex-1"
            style={{
              background: 'transparent',
              fontSize: '14px',
              color: 'var(--text-primary)',
              border: 'none',
              outline: 'none',
              fontFamily: 'inherit'
            }}
          />

          {/* Send button */}
          <button
            onClick={handleSend}
            disabled={!input.trim()}
            className="cursor-pointer transition-colors"
            style={{
              padding: '4px 12px',
              fontSize: '12px',
              color: 'var(--text-primary)',
              background: 'var(--bg-tertiary)',
              border: 'none',
              borderRadius: '4px',
              opacity: input.trim() ? 1 : 0.3,
              cursor: input.trim() ? 'pointer' : 'not-allowed'
            }}
          >
            send
          </button>
        </div>
      </div>
    </div>
  )
}
