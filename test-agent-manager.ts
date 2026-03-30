import 'dotenv/config'
import { AgentManager, getConfig } from './src/lib/agent-manager'

async function main() {
  const config = getConfig()
  const manager = AgentManager.getInstance(config)

  // Listen to events
  manager.on('output', (agentId: number, data: string) => {
    process.stdout.write(`[Agent ${agentId} Output] ${data}`)
  })

  manager.on('stateChange', (state) => {
    console.log(`[State Change] Agent ${state.agentId}: ${state.status}`, {
      task: state.currentTask,
      sandboxId: state.sandboxId,
      error: state.error,
    })
  })

  // Start a single agent
  console.log('Starting agent 1...')
  await manager.startAgent(1)

  // Get final state
  const finalState = manager.getAgentState(1)
  console.log('Final state:', finalState)

  // Get output
  const output = manager.getAgentOutput(1)
  console.log(`\nCaptured ${output.length} output lines`)

  // Stop agent
  await manager.stopAgent(1)
  console.log('Agent stopped')
}

main().catch(console.error)
