import { NextRequest, NextResponse } from 'next/server'
import { taskDb } from '@/lib/services/task-db'
import { broadcastTaskUpdate, triggerAgentTaskCheck } from '@/lib/socket-handler'
import type { CreateTaskItemRequest, TaskMode, TaskStatus } from '@/lib/types'

/**
 * GET /api/v2/tasks
 * List tasks with optional filters
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)

    // Parse filters
    const statusParam = searchParams.get('status')
    const status = statusParam
      ? (statusParam.split(',') as TaskStatus[])
      : undefined

    const validOrderBy = ['priority', 'created_at', 'updated_at'] as const
    const validOrder = ['ASC', 'DESC'] as const
    const orderByParam = searchParams.get('orderBy') || 'created_at'
    const orderParam = searchParams.get('order') || 'DESC'

    if (!validOrderBy.includes(orderByParam as any)) {
      return NextResponse.json(
        { error: `Invalid orderBy. Must be one of: ${validOrderBy.join(', ')}` },
        { status: 400 }
      )
    }
    if (!validOrder.includes(orderParam.toUpperCase() as any)) {
      return NextResponse.json(
        { error: `Invalid order. Must be one of: ${validOrder.join(', ')}` },
        { status: 400 }
      )
    }

    const orderBy = orderByParam as 'priority' | 'created_at' | 'updated_at'
    const order = orderParam.toUpperCase() as 'ASC' | 'DESC'
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!) : undefined

    const tasks = taskDb.listTasks({
      status,
      orderBy,
      order,
      limit
    })

    return NextResponse.json({ tasks })
  } catch (error) {
    console.error('[API] Error listing tasks:', error)
    return NextResponse.json(
      { error: 'Failed to list tasks' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/v2/tasks
 * Create a new task
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as CreateTaskItemRequest

    if (!body.prompt || typeof body.prompt !== 'string') {
      return NextResponse.json(
        { error: 'prompt is required' },
        { status: 400 }
      )
    }

    const mode: TaskMode = body.mode || 'quick'
    const priority = body.priority ?? 50

    // Validate mode
    if (!['quick', 'interactive'].includes(mode)) {
      return NextResponse.json(
        { error: 'mode must be "quick" or "interactive"' },
        { status: 400 }
      )
    }

    // Validate priority
    if (priority < 1 || priority > 100) {
      return NextResponse.json(
        { error: 'priority must be between 1 and 100' },
        { status: 400 }
      )
    }

    const task = taskDb.createTask({
      prompt: body.prompt.trim(),
      mode,
      priority
    })

    // Broadcast task creation to all connected clients
    broadcastTaskUpdate('created', task)

    // For quick mode, trigger agents to check for new tasks
    if (mode === 'quick') {
      triggerAgentTaskCheck()
    }

    // For interactive mode, task stays in 'draft' status
    // For quick mode, task goes directly to 'pending'
    const clarificationNeeded = mode === 'interactive'

    return NextResponse.json({
      task,
      clarificationNeeded
    }, { status: 201 })
  } catch (error) {
    console.error('[API] Error creating task:', error)
    return NextResponse.json(
      { error: 'Failed to create task' },
      { status: 500 }
    )
  }
}
