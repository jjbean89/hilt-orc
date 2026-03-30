'use client'

import { useState, useEffect, useRef } from 'react'
import { X, Send, Loader2, CheckCircle, AlertCircle } from 'lucide-react'
import { useAppStore, useSelectedTaskItem } from '@/stores/app-store'
import type { ClarificationMessage, ClarifyResponse } from '@/lib/types'

interface TaskClarifierProps {
  isOpen: boolean
  onClose: () => void
}

export function TaskClarifier({ isOpen, onClose }: TaskClarifierProps) {
  const selectedTask = useSelectedTaskItem()
  const { updateTaskItem, setClarifying } = useAppStore()

  const [messages, setMessages] = useState<ClarificationMessage[]>([])
  const [inputValue, setInputValue] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [isComplete, setIsComplete] = useState(false)
  const [suggestedRequirements, setSuggestedRequirements] = useState<string[]>([])
  const [selectedRequirements, setSelectedRequirements] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)

  // Load existing conversation when task changes
  useEffect(() => {
    if (selectedTask && isOpen) {
      loadConversation()
    }
  }, [selectedTask?.id, isOpen])

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const loadConversation = async () => {
    if (!selectedTask) return

    try {
      const response = await fetch(`/api/v2/tasks/${selectedTask.id}/clarify`)
      if (response.ok) {
        const data = await response.json()
        setMessages(data.messages || [])

        // If no messages yet, start the clarification
        if (!data.messages || data.messages.length === 0) {
          await startClarification()
        }
      }
    } catch (err) {
      console.error('Failed to load conversation:', err)
    }
  }

  const startClarification = async () => {
    if (!selectedTask) return

    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/v2/tasks/${selectedTask.id}/clarify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({})
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to start clarification')
      }

      const data: ClarifyResponse = await response.json()
      handleClarifyResponse(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start clarification')
    } finally {
      setIsLoading(false)
    }
  }

  const sendMessage = async () => {
    if (!selectedTask || !inputValue.trim() || isLoading) return

    const userMessage = inputValue.trim()
    setInputValue('')
    setIsLoading(true)
    setError(null)

    // Optimistically add user message
    const tempUserMessage: ClarificationMessage = {
      id: `temp-${Date.now()}`,
      taskId: selectedTask.id,
      role: 'user',
      content: userMessage,
      createdAt: new Date().toISOString()
    }
    setMessages(prev => [...prev, tempUserMessage])

    try {
      const response = await fetch(`/api/v2/tasks/${selectedTask.id}/clarify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to send message')
      }

      const data: ClarifyResponse = await response.json()
      handleClarifyResponse(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message')
    } finally {
      setIsLoading(false)
    }
  }

  const handleClarifyResponse = (data: ClarifyResponse) => {
    // Add assistant message
    const assistantMessage: ClarificationMessage = {
      id: `assistant-${Date.now()}`,
      taskId: selectedTask!.id,
      role: 'assistant',
      content: data.message,
      createdAt: new Date().toISOString()
    }
    setMessages(prev => [...prev.filter(m => !m.id.startsWith('temp-')), assistantMessage])

    // Update state based on response
    setIsComplete(data.isComplete)
    if (data.suggestedRequirements) {
      setSuggestedRequirements(data.suggestedRequirements)
      setSelectedRequirements(data.suggestedRequirements)
    }
  }

  const toggleRequirement = (req: string) => {
    setSelectedRequirements(prev =>
      prev.includes(req)
        ? prev.filter(r => r !== req)
        : [...prev, req]
    )
  }

  const finalizeTask = async () => {
    if (!selectedTask || selectedRequirements.length === 0) return

    setIsLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/v2/tasks/${selectedTask.id}/clarify`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requirements: selectedRequirements })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to finalize task')
      }

      const data = await response.json()
      updateTaskItem(data.task)
      setClarifying(false)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to finalize task')
    } finally {
      setIsLoading(false)
    }
  }

  if (!isOpen || !selectedTask) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-2xl mx-4 h-[80vh] flex flex-col shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <div>
            <h2 className="text-lg font-semibold text-white">Clarify Task</h2>
            <p className="text-sm text-gray-400 truncate max-w-md">
              {selectedTask.originalPrompt}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-700 transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.filter(m => m.role !== 'system').map((message) => (
            <div
              key={message.id}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[80%] rounded-lg p-3 ${
                  message.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-800 text-gray-200'
                }`}
              >
                <p className="text-sm whitespace-pre-wrap">{message.content}</p>
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-gray-800 rounded-lg p-3 flex items-center gap-2">
                <Loader2 className="w-4 h-4 text-gray-400 animate-spin" />
                <span className="text-sm text-gray-400">Thinking...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Requirements selection (when complete) */}
        {isComplete && suggestedRequirements.length > 0 && (
          <div className="p-4 border-t border-gray-700 bg-gray-800/50">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle className="w-4 h-4 text-green-400" />
              <span className="text-sm font-medium text-green-400">
                Requirements extracted
              </span>
            </div>
            <div className="space-y-2 max-h-32 overflow-y-auto">
              {suggestedRequirements.map((req, idx) => (
                <label
                  key={idx}
                  className="flex items-start gap-2 cursor-pointer hover:bg-gray-700/50 p-2 rounded-lg transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={selectedRequirements.includes(req)}
                    onChange={() => toggleRequirement(req)}
                    className="mt-1 accent-blue-500"
                  />
                  <span className="text-sm text-gray-300">{req}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div className="p-4 border-t border-gray-700">
            <div className="flex items-center gap-2 p-3 bg-red-900/20 border border-red-700 rounded-lg text-red-400 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          </div>
        )}

        {/* Input / Actions */}
        <div className="p-4 border-t border-gray-700">
          {isComplete && suggestedRequirements.length > 0 ? (
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setIsComplete(false)}
                className="px-4 py-2 text-gray-300 hover:text-white transition-colors"
              >
                Continue Discussion
              </button>
              <button
                onClick={finalizeTask}
                disabled={selectedRequirements.length === 0 || isLoading}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Finalizing...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4" />
                    Finalize & Add to Queue
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && sendMessage()}
                placeholder="Type your response..."
                disabled={isLoading}
                className="flex-1 px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 disabled:opacity-50"
              />
              <button
                onClick={sendMessage}
                disabled={!inputValue.trim() || isLoading}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
