import { NextRequest, NextResponse } from 'next/server'
import { taskDb } from '@/lib/services/task-db'
import type { AddDependencyRequest } from '@/lib/types'

interface RouteParams {
  params: { id: string }
}

/**
 * GET /api/v2/tasks/:id/dependencies
 * Get dependencies for a task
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

    return NextResponse.json({
      dependencies,
      dependents
    })
  } catch (error) {
    console.error('[API] Error getting dependencies:', error)
    return NextResponse.json(
      { error: 'Failed to get dependencies' },
      { status: 500 }
    )
  }
}

/**
 * POST /api/v2/tasks/:id/dependencies
 * Add a dependency to a task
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

    // Can only add dependencies to draft or pending tasks
    if (!['draft', 'pending'].includes(task.status)) {
      return NextResponse.json(
        { error: 'Cannot add dependencies to a task that is in progress' },
        { status: 400 }
      )
    }

    const body = await request.json() as AddDependencyRequest

    if (!body.dependsOn) {
      return NextResponse.json(
        { error: 'dependsOn task ID is required' },
        { status: 400 }
      )
    }

    // Check that the dependency task exists
    const depTask = taskDb.getTask(body.dependsOn)
    if (!depTask) {
      return NextResponse.json(
        { error: 'Dependency task not found' },
        { status: 404 }
      )
    }

    // Add dependency
    const added = taskDb.addDependency(params.id, body.dependsOn)

    if (!added) {
      return NextResponse.json(
        { error: 'Dependency already exists' },
        { status: 400 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    if (error.message?.includes('circular')) {
      return NextResponse.json(
        { error: error.message },
        { status: 400 }
      )
    }
    console.error('[API] Error adding dependency:', error)
    return NextResponse.json(
      { error: 'Failed to add dependency' },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/v2/tasks/:id/dependencies
 * Remove a dependency from a task
 * Query param: dependsOn=<taskId>
 */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  try {
    const { searchParams } = new URL(request.url)
    const dependsOn = searchParams.get('dependsOn')

    if (!dependsOn) {
      return NextResponse.json(
        { error: 'dependsOn query parameter is required' },
        { status: 400 }
      )
    }

    const task = taskDb.getTask(params.id)

    if (!task) {
      return NextResponse.json(
        { error: 'Task not found' },
        { status: 404 }
      )
    }

    // Can only remove dependencies from draft or pending tasks
    if (!['draft', 'pending'].includes(task.status)) {
      return NextResponse.json(
        { error: 'Cannot remove dependencies from a task that is in progress' },
        { status: 400 }
      )
    }

    const removed = taskDb.removeDependency(params.id, dependsOn)

    if (!removed) {
      return NextResponse.json(
        { error: 'Dependency not found' },
        { status: 404 }
      )
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[API] Error removing dependency:', error)
    return NextResponse.json(
      { error: 'Failed to remove dependency' },
      { status: 500 }
    )
  }
}
