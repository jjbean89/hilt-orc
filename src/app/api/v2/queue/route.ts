import { NextRequest, NextResponse } from 'next/server'
import { taskQueue } from '@/lib/services/task-queue'
import type { AssignTaskRequest } from '@/lib/types'

/**
 * GET /api/v2/queue
 * Get current queue state
 */
export async function GET() {
  try {
    const state = taskQueue.getQueueState()
    return NextResponse.json(state)
  } catch (error) {
    console.error('[API] Error getting queue state:', error)
    return NextResponse.json(
      { error: 'Failed to get queue state' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/v2/queue/assign
 * Force assign a task to an agent
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as AssignTaskRequest

    if (!body.taskId) {
      return NextResponse.json(
        { error: 'taskId is required' },
        { status: 400 }
      )
    }

    if (typeof body.agentId !== 'number') {
      return NextResponse.json(
        { error: 'agentId must be a number' },
        { status: 400 }
      )
    }

    const claimed = taskQueue.claimTask(body.taskId, body.agentId)

    if (!claimed) {
      return NextResponse.json(
        { error: 'Failed to assign task. It may already be claimed or have unsatisfied dependencies.' },
        { status: 400 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API] Error assigning task:', error)
    return NextResponse.json(
      { error: 'Failed to assign task' },
      { status: 500 }
    )
  }
}
