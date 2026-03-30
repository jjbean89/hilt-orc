# AgentManager Documentation

## Overview

The `AgentManager` class is a singleton that manages multiple E2B sandbox agents working on tasks in parallel. It provides a clean API for starting/stopping agents, tracking their state, and receiving real-time updates via events.

## Features

- **Singleton Pattern**: Only one instance exists across the application
- **EventEmitter**: Emits events for output and state changes
- **Agent Lifecycle Management**: Start, stop, and monitor agents
- **State Tracking**: Track each agent's status, current task, and sandbox
- **Output Ring Buffer**: Store last 1000 lines of output per agent
- **Git-based Task Management**: Claim, work on, and complete tasks using git for coordination

## Installation

```bash
npm install
```

Ensure the following environment variables are set:

```bash
GITHUB_REPO=owner/repo
GITHUB_TOKEN=your_github_token
ANTHROPIC_API_KEY=your_anthropic_key
NUM_AGENTS=3
STALE_THRESHOLD_MS=1800000  # 30 minutes
```

## Usage

### Basic Example

```typescript
import { AgentManager, getConfig } from './src/lib/agent-manager'

const config = getConfig()
const manager = AgentManager.getInstance(config)

// Listen to events
manager.on('output', (agentId: number, data: string) => {
  console.log(`Agent ${agentId}:`, data)
})

manager.on('stateChange', (state) => {
  console.log(`Agent ${state.agentId} is now ${state.status}`)
})

// Start an agent
await manager.startAgent(1)

// Get agent state
const state = manager.getAgentState(1)
console.log(state)

// Get agent output
const output = manager.getAgentOutput(1)
console.log(output)

// Stop agent
await manager.stopAgent(1)
```

### Web Server Integration

```typescript
import express from 'express'
import { AgentManager, getConfig } from './src/lib/agent-manager'

const app = express()
const manager = AgentManager.getInstance(getConfig())

// Start agent endpoint
app.post('/agents/:id/start', async (req, res) => {
  const agentId = parseInt(req.params.id)
  await manager.startAgent(agentId)
  res.json({ success: true })
})

// Stop agent endpoint
app.post('/agents/:id/stop', async (req, res) => {
  const agentId = parseInt(req.params.id)
  await manager.stopAgent(agentId)
  res.json({ success: true })
})

// Get agent state
app.get('/agents/:id', (req, res) => {
  const agentId = parseInt(req.params.id)
  const state = manager.getAgentState(agentId)
  res.json(state)
})

// Get all agents
app.get('/agents', (req, res) => {
  const states = manager.getAllAgentStates()
  res.json(states)
})

// Get agent output
app.get('/agents/:id/output', (req, res) => {
  const agentId = parseInt(req.params.id)
  const output = manager.getAgentOutput(agentId)
  res.json(output)
})

// Stream events via SSE
app.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')

  const onOutput = (agentId: number, data: string) => {
    res.write(`event: output\ndata: ${JSON.stringify({ agentId, data })}\n\n`)
  }

  const onStateChange = (state) => {
    res.write(`event: stateChange\ndata: ${JSON.stringify(state)}\n\n`)
  }

  manager.on('output', onOutput)
  manager.on('stateChange', onStateChange)

  req.on('close', () => {
    manager.off('output', onOutput)
    manager.off('stateChange', onStateChange)
  })
})

app.listen(3000, () => {
  console.log('Server running on http://localhost:3000')
})
```

## API Reference

### AgentManager Methods

#### `static getInstance(config?: Config): AgentManager`

Get the singleton instance. First call requires config.

#### `static resetInstance(): void`

Reset the singleton (mainly for testing).

#### `async startAgent(agentId: number): Promise<void>`

Start an agent with the given ID. Creates sandbox, sets up environment, and starts the work loop.

#### `async stopAgent(agentId: number): Promise<void>`

Stop an agent and cleanup its sandbox.

#### `async sendInput(agentId: number, data: string): Promise<void>`

Send input to agent's process (placeholder - not yet implemented in E2B SDK).

#### `getAgentState(agentId: number): AgentState | null`

Get current state of an agent.

#### `getAllAgentStates(): AgentState[]`

Get states of all agents.

#### `getAgentOutput(agentId: number): string[]`

Get output buffer for an agent (last 1000 lines).

### Events

#### `'output'` Event

Emitted when an agent produces output.

```typescript
manager.on('output', (agentId: number, data: string) => {
  console.log(`Agent ${agentId}: ${data}`)
})
```

#### `'stateChange'` Event

Emitted when an agent's state changes.

```typescript
manager.on('stateChange', (state: AgentState) => {
  console.log(`Agent ${state.agentId} is now ${state.status}`)
})
```

### Types

#### `AgentStatus`

```typescript
type AgentStatus = 'idle' | 'starting' | 'claiming' | 'working' | 'completing' | 'stopping' | 'error'
```

#### `AgentState`

```typescript
interface AgentState {
  agentId: number
  status: AgentStatus
  currentTask: string | null
  sandboxId: string | null
  error: string | null
  lastUpdate: Date
}
```

#### `Config`

```typescript
interface Config {
  repo: string              // GitHub repo (owner/name)
  token: string             // GitHub token
  numAgents: number         // Number of parallel agents
  staleThresholdMs: number  // Time before task is considered stale
}
```

## How It Works

### Agent Work Loop

1. **Reclaim Stale Tasks**: Check for tasks stuck in `in_progress` for too long
2. **Claim Task**: Try to move a task from `pending` to `in_progress` via git
3. **Work on Task**: Run Claude Code with the task content
4. **Create PR**: Commit changes and create a pull request
5. **Complete Task**: Move task to `done` folder

### Task Coordination

Tasks are coordinated using git commits. Each agent tries to claim a task by moving it from `tasks/pending/` to `tasks/in_progress/` and pushing to main. If the push succeeds, the agent claimed the task. If it fails, another agent got there first.

### Sandbox Lifecycle

Sandboxes are kept alive after completing a task (not immediately killed). This allows for potential reuse and reduces startup overhead. The web server can decide when to stop agents.

## Testing

Run the test file:

```bash
npx tsx test-agent-manager.ts
```

Note: This requires valid credentials and will create actual E2B sandboxes.

## Implementation Notes

- All logic is ported from `parallel-agents.ts`
- The singleton pattern ensures only one AgentManager instance
- Events allow real-time updates to web dashboards
- Output buffering prevents memory issues with long-running agents
- State tracking provides visibility into what each agent is doing
