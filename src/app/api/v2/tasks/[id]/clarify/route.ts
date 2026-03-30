import { NextRequest, NextResponse } from 'next/server'
import { taskDb } from '@/lib/services/task-db'
import { clarificationService } from '@/lib/services/clarification'
import { broadcastTaskUpdate, triggerAgentTaskCheck } from '@/lib/socket-handler'
import type { ClarifyRequest, FinalizeTaskRequest } from '@/lib/types'

interface RouteParams {
  params: { id: string }
}

/**
 * POST /api/v2/tasks/:id/clarify
 * Start or continue clarification conversation
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const task = taskDb.getTask(params.id)

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    // Only draft tasks can be clarified
    if (task.status !== 'draft') {
      return NextResponse.json(
        { error: 'Task is not in draft status' },
        { status: 400 }
      )
    }

    const body = await request.json() as ClarifyRequest
    const response = await clarificationService.clarify(params.id, body.message)

    return NextResponse.json(response)
  } catch (error) {
    console.error('[API] Error in clarification:', error)
    return NextResponse.json(
      { error: 'Failed to process clarification' },
      { status: 500 }
    )
  }
}

/**
 * GET /api/v2/tasks/:id/clarify
 * Get clarification conversation history
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const task = taskDb.getTask(params.id)

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    const messages = taskDb.getClarificationMessages(params.id)

    return NextResponse.json({ messages })
  } catch (error) {
    console.error('[API] Error getting clarification:', error)
    return NextResponse.json(
      { error: 'Failed to get clarification' },
      { status: 500 }
    )
  }
}

/**
 * PUT /api/v2/tasks/:id/clarify
 * Finalize clarification and move task to pending
 */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  try {
    const task = taskDb.getTask(params.id)

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    if (task.status !== 'draft') {
      return NextResponse.json(
        { error: 'Task is not in draft status' },
        { status: 400 }
      )
    }

    const body = await request.json() as FinalizeTaskRequest

    if (!body.requirements || !Array.isArray(body.requirements)) {
      return NextResponse.json(
        { error: 'requirements array is required' },
        { status: 400 }
      )
    }

    const updatedTask = await clarificationService.finalize(params.id, body.requirements)

    // Broadcast update and trigger agents to check for new tasks
    broadcastTaskUpdate('updated', updatedTask)
    triggerAgentTaskCheck()

    return NextResponse.json({ task: updatedTask })
  } catch (error) {
    console.error('[API] Error finalizing clarification:', error)
    return NextResponse.json(
      { error: 'Failed to finalize clarification' },
      { status: 500 }
    )
  }
}
