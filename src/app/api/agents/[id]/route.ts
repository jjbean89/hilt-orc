import { NextRequest, NextResponse } from 'next/server'
import { AgentManager, getConfig } from '@/lib/agent-manager'

// Initialize AgentManager
let agentManager: AgentManager | null = null

function getAgentManager(): AgentManager {
  if (!agentManager) {
    const config = getConfig()
    agentManager = AgentManager.getInstance(config)
  }
  return agentManager
}

/**
 * GET /api/agents/[id]
 * Get single agent state and output buffer
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const agentId = parseInt(id, 10)

    if (isNaN(agentId)) {
      return NextResponse.json(
        { error: 'Invalid agent ID. Must be a number' },
        { status: 400 }
      )
    }

    const manager = getAgentManager()
    const state = manager.getAgentState(agentId)

    if (!state) {
      return NextResponse.json(
        { error: `Agent ${agentId} not found` },
        { status: 404 }
      )
    }

    const output = manager.getAgentOutput(agentId)

    return NextResponse.json({
      state,
      output
    })
  } catch (error) {
    console.error('Error getting agent:', error)
    return NextResponse.json(
      { error: 'Failed to get agent', message: String(error) },
      { status: 500 }
    )
  }
}

/**
 * DELETE /api/agents/[id]
 * Stop a specific agent
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const agentId = parseInt(id, 10)

    if (isNaN(agentId)) {
      return NextResponse.json(
        { error: 'Invalid agent ID. Must be a number' },
        { status: 400 }
      )
    }

    const manager = getAgentManager()
    const state = manager.getAgentState(agentId)

    if (!state) {
      return NextResponse.json(
        { error: `Agent ${agentId} not found` },
        { status: 404 }
      )
    }

    await manager.stopAgent(agentId)

    return NextResponse.json({
      message: `Agent ${agentId} stopped successfully`
    })
  } catch (error) {
    console.error('Error stopping agent:', error)
    return NextResponse.json(
      { error: 'Failed to stop agent', message: String(error) },
      { status: 500 }
    )
  }
}
