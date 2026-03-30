import { NextRequest, NextResponse } from 'next/server'
import { AgentManager, getConfig } from '@/lib/agent-manager'
import { registerAgentManager } from '@/lib/socket-handler'

// Initialize AgentManager
let agentManager: AgentManager | null = null

function getAgentManager(): AgentManager {
  if (!agentManager) {
    const config = getConfig()
    agentManager = AgentManager.getInstance(config)
    // Register with Socket.IO for event broadcasting
    registerAgentManager(agentManager)
  }
  return agentManager
}

/**
 * GET /api/agents
 * List all agents and their states
 */
export async function GET() {
  try {
    const manager = getAgentManager()
    const agents = manager.getAllAgentStates()

    return NextResponse.json({
      agents,
      count: agents.length
    })
  } catch (error) {
    console.error('Error getting agents:', error)
    return NextResponse.json(
      { error: 'Failed to get agents', message: String(error) },
      { status: 500 }
    )
  }
}

/**
 * POST /api/agents
 * Start new agent(s)
 *
 * Request body: { count: number }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { count } = body

    // Validate count
    if (!count || typeof count !== 'number' || count < 1 || count > 10) {
      return NextResponse.json(
        { error: 'Invalid count. Must be a number between 1 and 10' },
        { status: 400 }
      )
    }

    const manager = getAgentManager()
    const existingAgents = manager.getAllAgentStates()

    // Find next available agent IDs
    const existingIds = new Set(existingAgents.map(a => a.agentId))
    const newAgentIds: number[] = []

    let nextId = 1
    while (newAgentIds.length < count) {
      if (!existingIds.has(nextId)) {
        newAgentIds.push(nextId)
      }
      nextId++
    }

    // Start agents asynchronously (don't await)
    newAgentIds.forEach(agentId => {
      manager.startAgent(agentId).catch(err => {
        console.error(`Error starting agent ${agentId}:`, err)
      })
    })

    return NextResponse.json({
      message: `Started ${count} agent(s)`,
      agentIds: newAgentIds
    }, { status: 201 })

  } catch (error) {
    console.error('Error starting agents:', error)
    return NextResponse.json(
      { error: 'Failed to start agents', message: String(error) },
      { status: 500 }
    )
  }
}
