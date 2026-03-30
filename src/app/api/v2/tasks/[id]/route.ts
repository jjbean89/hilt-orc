import { NextRequest, NextResponse } from 'next/server'
import { taskDb } from '@/lib/services/task-db'
import { broadcastTaskUpdate } from '@/lib/socket-handler'
import type { UpdateTaskItemRequest } from '@/lib/types'

interface RouteParams {
  params: { id: string }
}

/**
 * GET /api/v2/tasks/:id
 * Get a single task with dependencies and requirements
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

    const dependencies = taskDb.getTaskDependencies(params.id)
    const dependents = taskDb.getTaskDependents(params.id)
    const requirements = taskDb.getRequirements(params.id)
    const clarifications = taskDb.getClarificationMessages(params.id)
    const assignments = taskDb.getAssignmentHistory(params.id)

    return NextResponse.json({
      task,
      dependencies,
      dependents,
      requirements,
      clarifications,
      assignments
    })
  } catch (error) {
    console.error('[API] Error getting task:', error)
    return NextResponse.json(
      { error: 'Failed to get task' },
      { status: 500 }
    )
  }
}

/**
 * PATCH /api/v2/tasks/:id
 * Update a task (only if not claimed/in_progress)
 */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const task = taskDb.getTask(params.id)

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    // Don't allow updates to claimed or in_progress tasks
    if (['claimed', 'in_progress'].includes(task.status)) {
      return NextResponse.json(
        { error: 'Cannot update a task that is being worked on' },
        { status: 400 }
      )
    }

    const body = await request.json() as UpdateTaskItemRequest
    const updates: any = {}

    if (body.title !== undefined) {
      updates.title = body.title
    }
    if (body.refinedPrompt !== undefined) {
      updates.refined_prompt = body.refinedPrompt
    }
    if (body.priority !== undefined) {
      if (body.priority < 1 || body.priority > 100) {
        return NextResponse.json(
          { error: 'priority must be between 1 and 100' },
          { status: 400 }
        )
      }
      updates.priority = body.priority
    }
    if (body.status !== undefined) {
      // Only allow certain status transitions
      const allowedTransitions: Record<string, string[]> = {
        draft: ['pending'],
        pending: ['draft'],
        failed: ['pending']
      }
      const allowed = allowedTransitions[task.status] || []
      if (!allowed.includes(body.status)) {
        return NextResponse.json(
          { error: `Cannot transition from ${task.status} to ${body.status}` },
          { status: 400 }
        )
      }
      updates.status = body.status
    }
    if (body.filesTouched !== undefined) {
      updates.files_touched = body.filesTouched
    }
    if (body.estimatedComplexity !== undefined) {
      updates.estimated_complexity = body.estimatedComplexity
    }

    const updatedTask = taskDb.updateTask(params.id, updates)

    // Broadcast update to all connected clients
    if (updatedTask) {
      broadcastTaskUpdate('updated', updatedTask)
    }

    return NextResponse.json({ task: updatedTask })
  } catch (error) {
    console.error('[API] Error updating task:', error)
    return NextResponse.json(
      { error: 'Failed to update task' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/v2/tasks/:id
 * Delete a task (only if not claimed/in_progress)
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const task = taskDb.getTask(params.id)

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    // Don't allow deletion of claimed or in_progress tasks
    if (['claimed', 'in_progress'].includes(task.status)) {
      return NextResponse.json(
        { error: 'Cannot delete a task that is being worked on' },
        { status: 400 }
      )
    }

    // Get task before deleting for broadcast
    const taskToDelete = task

    const deleted = taskDb.deleteTask(params.id)

    if (!deleted) {
      return NextResponse.json(
        { error: 'Failed to delete task' },
        { status: 500 }
      )
    }

    // Broadcast deletion to all connected clients
    broadcastTaskUpdate('deleted', taskToDelete)

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API] Error deleting task:', error)
    return NextResponse.json(
      { error: 'Failed to delete task' },
      { status: 500 }
    )
  }
}
