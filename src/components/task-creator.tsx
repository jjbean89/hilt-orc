'use client'

import { useState } from 'react'
import { X, Sparkles, Zap, Loader2 } from 'lucide-react'
import { useAppStore } from '@/stores/app-store'

interface TaskCreatorProps {
  isOpen: boolean
  onClose: () => void
}

export function TaskCreator({ isOpen, onClose }: TaskCreatorProps) {
  const [prompt, setPrompt] = useState('')
  const [mode, setMode] = useState<'quick' | 'interactive'>('quick')
  const [priority, setPriority] = useState(50)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { addTaskItem, selectTask, setClarifying } = useAppStore()

  const handleSubmit = async () => {
    if (!prompt.trim()) return

    setIsSubmitting(true)
    setError(null)

    try {
      const response = await fetch('/api/v2/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          mode,
          priority
        })
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to create task')
      }

      const data = await response.json()

      // Task will be broadcast via socket, but we can also add it immediately
      addTaskItem(data.task)

      // If interactive mode, select the task and open clarification
      if (data.clarificationNeeded) {
        selectTask(data.task.id)
        setClarifying(true)
      }

      // Reset form and close
      setPrompt('')
      setMode('quick')
      setPriority(50)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create task')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-gray-900 border border-gray-700 rounded-xl w-full max-w-lg mx-4 shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-gray-700">
          <h2 className="text-lg font-semibold text-white">Create Task</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-700 transition-colors"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          {/* Prompt input */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              What do you want to accomplish?
            </label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="e.g., Add a dark mode toggle to the settings page"
              rows={4}
              className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 resize-none"
              autoFocus
            />
          </div>

          {/* Mode selection */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Task Mode
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setMode('quick')}
                className={`p-3 rounded-lg border text-left transition-colors ${
                  mode === 'quick'
                    ? 'border-blue-500 bg-blue-500/10'
                    : 'border-gray-700 hover:border-gray-600'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Zap className={`w-4 h-4 ${mode === 'quick' ? 'text-blue-400' : 'text-gray-400'}`} />
                  <span className={`font-medium ${mode === 'quick' ? 'text-blue-400' : 'text-white'}`}>
                    Quick
                  </span>
                </div>
                <p className="text-xs text-gray-400">
                  Start immediately without clarification
                </p>
              </button>

              <button
                onClick={() => setMode('interactive')}
                className={`p-3 rounded-lg border text-left transition-colors ${
                  mode === 'interactive'
                    ? 'border-purple-500 bg-purple-500/10'
                    : 'border-gray-700 hover:border-gray-600'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <Sparkles className={`w-4 h-4 ${mode === 'interactive' ? 'text-purple-400' : 'text-gray-400'}`} />
                  <span className={`font-medium ${mode === 'interactive' ? 'text-purple-400' : 'text-white'}`}>
                    Clarify
                  </span>
                </div>
                <p className="text-xs text-gray-400">
                  AI helps refine requirements first
                </p>
              </button>
            </div>
          </div>

          {/* Priority slider */}
          <div>
            <label className="block text-sm font-medium text-gray-300 mb-2">
              Priority: {priority}
            </label>
            <input
              type="range"
              min="1"
              max="100"
              value={priority}
              onChange={(e) => setPriority(parseInt(e.target.value))}
              className="w-full accent-blue-500"
            />
            <div className="flex justify-between text-xs text-gray-500 mt-1">
              <span>Low</span>
              <span>High</span>
            </div>
          </div>

          {/* Error message */}
          {error && (
            <div className="p-3 bg-red-900/20 border border-red-700 rounded-lg text-red-400 text-sm">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-4 border-t border-gray-700">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-300 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={!prompt.trim() || isSubmitting}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-lg transition-colors"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating...
              </>
            ) : (
              <>
                {mode === 'interactive' ? (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Start Clarification
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Create Task
                  </>
                )}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
