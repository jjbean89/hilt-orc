import 'dotenv/config'
import { EventEmitter } from 'events'
import { Sandbox } from 'e2b'
import { taskQueue } from './services/task-queue'
import { taskDb } from './services/task-db'
import type { TaskItem } from './types'

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface Config {
  repo: string
  token: string
  numAgents: number
  staleThresholdMs: number
}

export type AgentStatus = 'idle' | 'starting' | 'claiming' | 'working' | 'completing' | 'stopping' | 'error'

export interface AgentState {
  agentId: number
  status: AgentStatus
  currentTask: string | null
  currentTaskId: string | null
  sandboxId: string | null
  error: string | null
  lastUpdate: Date
}

interface AgentContext {
  sandbox: Sandbox | null
  state: AgentState
  outputBuffer: RingBuffer
  processPid: number | null
  currentTaskItem: TaskItem | null
}

// ============================================================================
// Ring Buffer Implementation
// ============================================================================

class RingBuffer {
  private buffer: string[] = []
  private maxSize: number

  constructor(maxSize: number = 1000) {
    this.maxSize = maxSize
  }

  append(data: string): void {
    this.buffer.push(data)
    if (this.buffer.length > this.maxSize) {
      this.buffer.shift()
    }
  }

  getAll(): string[] {
    return [...this.buffer]
  }

  clear(): void {
    this.buffer = []
  }
}

// ============================================================================
// AgentManager Class (Singleton via global)
// ============================================================================

// Use global to persist singleton across Next.js hot reloads and module boundaries
declare global {
  var __agentManager: AgentManager | undefined
}

export class AgentManager extends EventEmitter {
  private config: Config
  private agents: Map<number, AgentContext> = new Map()

  private constructor(config: Config) {
    super()
    this.config = config
  }

  /**
   * Get the singleton instance of AgentManager
   * Uses globalThis to share instance across module boundaries
   */
  static getInstance(config?: Config): AgentManager {
    if (!globalThis.__agentManager) {
      if (!config) {
        throw new Error('Config required for first initialization')
      }
      globalThis.__agentManager = new AgentManager(config)
      console.log('[AgentManager] Created new instance')

      // Notify socket handler that manager is ready
      const io = (globalThis as any).io
      if (io) {
        console.log('[AgentManager] Socket.IO available, attaching listeners')
      }
    }
    return globalThis.__agentManager
  }

  /**
   * Check if instance exists (without throwing)
   */
  static hasInstance(): boolean {
    return !!globalThis.__agentManager
  }

  /**
   * Reset the singleton instance (mainly for testing)
   */
  static resetInstance(): void {
    globalThis.__agentManager = undefined
  }

  // ==========================================================================
  // Public API - Agent Lifecycle
  // ==========================================================================

  /**
   * Start an agent - creates sandbox, sets up environment, starts work loop
   */
  async startAgent(agentId: number): Promise<void> {
    const log = (msg: string) => this.log(agentId, msg)
    const logErr = (msg: string) => this.logError(agentId, msg)

    // Check if agent already exists
    if (this.agents.has(agentId)) {
      logErr('Agent already exists')
      return
    }

    // Initialize agent context
    const context: AgentContext = {
      sandbox: null,
      state: {
        agentId,
        status: 'starting',
        currentTask: null,
        currentTaskId: null,
        sandboxId: null,
        error: null,
        lastUpdate: new Date(),
      },
      outputBuffer: new RingBuffer(1000),
      processPid: null,
      currentTaskItem: null,
    }

    this.agents.set(agentId, context)
    this.emitStateChange(context.state)

    try {
      log('Starting...')

      // Create sandbox with longer timeout for Claude Code tasks
      const sandbox = await Sandbox.create('claude', {
        envs: {
          ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!,
          GITHUB_TOKEN: this.config.token,
        },
        timeoutMs: 1800_000, // 30 minutes - Claude Code can take a while
      })

      context.sandbox = sandbox
      context.state.sandboxId = sandbox.sandboxId
      log(`Sandbox created: ${sandbox.sandboxId}`)

      // Setup sandbox
      const setupOk = await this.setupSandbox(sandbox, agentId)
      if (!setupOk) {
        logErr('Setup failed')
        context.state.status = 'error'
        context.state.error = 'Setup failed'
        this.emitStateChange(context.state)
        return
      }

      // Start work loop
      await this.workLoop(agentId)

    } catch (error) {
      logErr(`Error: ${error}`)
      context.state.status = 'error'
      context.state.error = String(error)
      this.emitStateChange(context.state)
    }
  }

  /**
   * Stop an agent - kills sandbox and cleans up
   */
  async stopAgent(agentId: number): Promise<void> {
    const context = this.agents.get(agentId)
    if (!context) {
      return
    }

    const log = (msg: string) => this.log(agentId, msg)

    context.state.status = 'stopping'
    this.emitStateChange(context.state)

    if (context.sandbox) {
      try {
        await context.sandbox.kill()
        log('Sandbox closed')
      } catch (error) {
        log(`Error killing sandbox: ${error}`)
      }
    }

    this.agents.delete(agentId)
  }

  /**
   * Send input to an agent's running process
   */
  async sendInput(agentId: number, data: string): Promise<void> {
    const context = this.agents.get(agentId)
    if (!context || !context.sandbox) {
      throw new Error(`Agent ${agentId} not found or sandbox not available`)
    }

    // Note: E2B SDK doesn't currently support sending stdin to running processes
    // This is a placeholder for future implementation
    // For now, we log a warning
    this.logError(agentId, 'sendInput not yet implemented in E2B SDK')
  }

  /**
   * Get the current state of an agent
   */
  getAgentState(agentId: number): AgentState | null {
    const context = this.agents.get(agentId)
    return context ? { ...context.state } : null
  }

  /**
   * Get all agent states
   */
  getAllAgentStates(): AgentState[] {
    return Array.from(this.agents.values()).map(ctx => ({ ...ctx.state }))
  }

  /**
   * Get output buffer for an agent
   */
  getAgentOutput(agentId: number): string[] {
    const context = this.agents.get(agentId)
    return context ? context.outputBuffer.getAll() : []
  }

  /**
   * Get current queue state
   */
  getQueueState() {
    return taskQueue.getQueueState()
  }

  /**
   * Get tasks for an agent
   */
  getAgentTasks(agentId: number) {
    return taskQueue.getAgentTasks(agentId)
  }

  /**
   * Trigger agent to check for new tasks
   * This can be called when new tasks are added to the queue
   */
  async triggerTaskCheck(): Promise<void> {
    // Find idle agents and restart their work loops
    for (const [agentId, context] of this.agents) {
      if (context.state.status === 'idle' && context.sandbox) {
        this.log(agentId, 'New tasks available, resuming work loop...')
        // Restart work loop in background
        this.workLoop(agentId).catch(err => {
          this.logError(agentId, `Work loop error: ${err.message}`)
        })
      }
    }
  }

  // ==========================================================================
  // Private Methods - Core Logic from parallel-agents.ts
  // ==========================================================================

  /**
   * Run a command with streaming output to the terminal
   */
  private async runWithStreaming(
    sandbox: Sandbox,
    agentId: number,
    command: string,
    options: { timeoutMs?: number; hideCommand?: boolean } = {}
  ): Promise<{ exitCode: number; stdout: string; stderr: string }> {
    const context = this.agents.get(agentId)
    const timeoutMs = options.timeoutMs || 30_000

    // Show command being run (unless it contains sensitive data)
    if (!options.hideCommand) {
      this.emitOutput(agentId, `$ ${command}\n`)
      context?.outputBuffer.append(`$ ${command}\n`)
    }

    try {
      const result = await sandbox.commands.run(command, {
        timeoutMs,
        onStdout: (data) => {
          this.emitOutput(agentId, data)
          context?.outputBuffer.append(data)
        },
        onStderr: (data) => {
          this.emitOutput(agentId, data)
          context?.outputBuffer.append(data)
        },
      })

      return result
    } catch (err: any) {
      const errorMsg = `Command failed: ${err.message || err}\n`
      this.emitOutput(agentId, errorMsg)
      context?.outputBuffer.append(errorMsg)
      throw err
    }
  }

  private async setupSandbox(sandbox: Sandbox, agentId: number): Promise<boolean> {
    const log = (msg: string) => this.log(agentId, msg)
    const logErr = (msg: string) => this.logError(agentId, msg)

    // Configure git
    log('Configuring git...')
    await this.runWithStreaming(sandbox, agentId,
      `git config --global user.email "bot-${agentId}@e2b.dev" && git config --global user.name "E2B Bot ${agentId}"`,
      { timeoutMs: 10_000 }
    )

    // Clone repo (hide command since it contains token)
    log('Cloning repo...')
    const cloneResult = await sandbox.commands.run(
      `git clone https://x-access-token:${this.config.token}@github.com/${this.config.repo}.git /home/user/repo 2>&1`,
      {
        timeoutMs: 60_000,
        onStdout: (data) => {
          this.emitOutput(agentId, data)
          this.agents.get(agentId)?.outputBuffer.append(data)
        },
        onStderr: (data) => {
          this.emitOutput(agentId, data)
          this.agents.get(agentId)?.outputBuffer.append(data)
        },
      }
    )
    if (cloneResult.exitCode !== 0) {
      logErr(`Clone failed: ${cloneResult.stderr}`)
      return false
    }

    // Note: Task directories are no longer needed - tasks are managed via SQLite database

    // Try to install gh CLI (optional - we use git directly for most operations)
    log('Installing GitHub CLI (this may take a minute)...')
    try {
      const installResult = await this.runWithStreaming(sandbox, agentId,
        `(type -p wget >/dev/null || (sudo apt update && sudo apt-get install wget -y)) \
        && sudo mkdir -p -m 755 /etc/apt/keyrings \
        && out=$(mktemp) && wget -nv -O$out https://cli.github.com/packages/githubcli-archive-keyring.gpg \
        && cat $out | sudo tee /etc/apt/keyrings/githubcli-archive-keyring.gpg > /dev/null \
        && sudo chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg \
        && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | sudo tee /etc/apt/sources.list.d/github-cli.list > /dev/null \
        && sudo apt update \
        && sudo apt install gh -y 2>&1`,
        { timeoutMs: 120_000 }
      )
      if (installResult.exitCode !== 0) {
        log(`gh install failed (non-fatal), continuing...`)
      } else {
        // Authenticate gh if installed (hide since it contains token)
        const authResult = await sandbox.commands.run(
          `echo "${this.config.token}" | gh auth login --with-token 2>&1`,
          { timeoutMs: 30_000 }
        )
        if (authResult.exitCode !== 0) {
          log(`gh auth failed (non-fatal)`)
        } else {
          log('GitHub CLI authenticated')
        }
      }
    } catch (err) {
      log(`gh CLI setup skipped: ${err}`)
    }

    log('Setup complete')
    return true
  }

  private async reclaimStaleTasks(agentId: number): Promise<void> {
    const log = (msg: string) => this.log(agentId, msg)

    // Use the TaskQueueService to reclaim stale tasks
    const reclaimed = taskQueue.reclaimStaleTasks(this.config.staleThresholdMs)

    if (reclaimed > 0) {
      log(`Reclaimed ${reclaimed} stale task(s)`)
    }
  }

  private async claimTaskFromQueue(sandbox: Sandbox, agentId: number): Promise<TaskItem | null> {
    const log = (msg: string) => this.log(agentId, msg)

    // Pull latest changes to have latest code
    log('Pulling latest changes...')
    await this.runWithStreaming(sandbox, agentId,
      'cd /home/user/repo && git pull origin main 2>&1',
      { timeoutMs: 30_000 }
    )

    // Get next available task from queue
    const task = taskQueue.getNextAvailableTask(agentId)

    if (!task) {
      log('No pending tasks in queue')
      return null
    }

    log(`Found available task: ${task.title} (${task.id})`)

    // Try to claim the task atomically
    const claimed = taskQueue.claimTask(task.id, agentId)

    if (!claimed) {
      log(`Failed to claim task ${task.id} (may have conflict or already claimed)`)
      return null
    }

    log(`Successfully claimed: ${task.title}`)

    // Start the task (move from claimed to in_progress)
    taskQueue.startTask(task.id, agentId)

    return task
  }

  private async workOnTask(
    sandbox: Sandbox,
    agentId: number,
    task: TaskItem
  ): Promise<boolean> {
    const log = (msg: string) => this.log(agentId, msg)
    const logErr = (msg: string) => this.logError(agentId, msg)
    const context = this.agents.get(agentId)!

    // Pull latest main to get other agents' completed work
    log('Pulling latest changes...')
    await this.runWithStreaming(sandbox, agentId,
      `cd /home/user/repo && git pull origin main 2>&1`,
      { timeoutMs: 30_000 }
    )

    // Use refined prompt if available, otherwise original prompt
    const taskContent = task.refinedPrompt || task.originalPrompt

    // Build prompt with task context
    let prompt = `You are working on the following task:\n\n${taskContent}\n\n`

    // Get requirements from database and add to prompt
    const requirements = taskDb.getRequirements(task.id)
    if (requirements.length > 0) {
      prompt += `Requirements:\n${requirements.map(r => `- ${r.requirement}`).join('\n')}\n\n`
    }

    // Add file hints if available
    if (task.filesTouched && task.filesTouched.length > 0) {
      prompt += `Files that may need modification:\n${task.filesTouched.map(f => `- ${f}`).join('\n')}\n\n`
    }

    prompt += `Please implement this task. Create or modify the necessary files.\nWhen done, make sure all changes are saved.`

    // Write prompt to a file (E2B docs recommend passing prompt directly, but we need to escape it)
    await sandbox.files.write('/tmp/prompt.txt', prompt)

    log('Running Claude Code...')
    this.emitOutput(agentId, '\n--- CLAUDE CODE OUTPUT ---\n')
    context.outputBuffer.append('\n--- CLAUDE CODE OUTPUT ---\n')

    let claudeResult: { exitCode: number; stdout: string; stderr: string }
    try {
      // Use $(cat file) to pass prompt as argument, matching E2B docs pattern
      claudeResult = await sandbox.commands.run(
        `cd /home/user/repo && claude --dangerously-skip-permissions -p "$(cat /tmp/prompt.txt)"`,
        {
          timeoutMs: 300_000,
          onStdout: (data) => {
            this.emitOutput(agentId, data)
            context.outputBuffer.append(data)
          },
          onStderr: (data) => {
            this.emitOutput(agentId, data)
            context.outputBuffer.append(data)
          },
        }
      )
    } catch (err: any) {
      const errorMsg = `\n\nCLAUDE CODE ERROR: ${err.message || err}\n`
      this.emitOutput(agentId, errorMsg)
      context.outputBuffer.append(errorMsg)

      // Log full error details
      if (err.stdout) {
        this.emitOutput(agentId, `STDOUT: ${err.stdout}\n`)
        context.outputBuffer.append(`STDOUT: ${err.stdout}\n`)
      }
      if (err.stderr) {
        this.emitOutput(agentId, `STDERR: ${err.stderr}\n`)
        context.outputBuffer.append(`STDERR: ${err.stderr}\n`)
      }

      logErr(`Claude Code failed: ${err.message || err}`)

      this.emitOutput(agentId, '\n--- END CLAUDE CODE OUTPUT ---\n')
      context.outputBuffer.append('\n--- END CLAUDE CODE OUTPUT ---\n')
      return false
    }

    this.emitOutput(agentId, '\n--- END CLAUDE CODE OUTPUT ---\n')
    context.outputBuffer.append('\n--- END CLAUDE CODE OUTPUT ---\n')
    log(`Claude exit code: ${claudeResult.exitCode}`)

    if (claudeResult.exitCode !== 0) {
      // Log detailed exit info
      const exitInfo = `Exit code ${claudeResult.exitCode}\nSTDOUT: ${claudeResult.stdout}\nSTDERR: ${claudeResult.stderr}`
      this.emitOutput(agentId, exitInfo + '\n')
      context.outputBuffer.append(exitInfo + '\n')
      logErr(`Claude Code exited with code ${claudeResult.exitCode}`)
      return false
    }

    // Check for changes
    log('Checking for changes...')
    const status = await this.runWithStreaming(sandbox, agentId,
      `cd /home/user/repo && git status --porcelain`,
      { timeoutMs: 10_000 }
    )

    if (!status.stdout.trim()) {
      log('No changes made by Claude')
      return false
    }

    // Commit changes
    log('Committing changes...')
    // Escape quotes in task title for shell
    const safeTitle = task.title.replace(/"/g, '\\"')
    const commitMsg = `Complete task: ${safeTitle}`
    await this.runWithStreaming(sandbox, agentId,
      `cd /home/user/repo && git add -A && git commit -m "${commitMsg}" 2>&1`,
      { timeoutMs: 30_000 }
    )

    // Push directly to main (with retry on conflict)
    log('Pushing to main...')
    let pushAttempts = 0
    const maxAttempts = 3

    while (pushAttempts < maxAttempts) {
      pushAttempts++

      // Pull latest before pushing to handle concurrent pushes
      await this.runWithStreaming(sandbox, agentId,
        `cd /home/user/repo && git pull --rebase origin main 2>&1`,
        { timeoutMs: 30_000 }
      )

      const pushResult = await this.runWithStreaming(sandbox, agentId,
        `cd /home/user/repo && git push origin main 2>&1`,
        { timeoutMs: 60_000 }
      )

      if (pushResult.exitCode === 0) {
        log('Pushed to main successfully')
        break
      }

      if (pushAttempts < maxAttempts) {
        log(`Push failed (attempt ${pushAttempts}), retrying...`)
        await new Promise(resolve => setTimeout(resolve, 2000))
      } else {
        logErr(`Push failed after ${maxAttempts} attempts`)
        return false
      }
    }

    return true
  }

  private async completeTaskInDb(agentId: number, task: TaskItem): Promise<void> {
    const log = (msg: string) => this.log(agentId, msg)

    // Mark task as completed in database
    const completed = taskQueue.completeTask(task.id, agentId)

    if (completed) {
      log(`Task completed in database: ${task.title}`)
      // Emit task completion event
      this.emit('taskComplete', { taskId: task.id, agentId })
    } else {
      log(`Failed to mark task as completed in database`)
    }
  }

  private async workLoop(agentId: number): Promise<void> {
    const context = this.agents.get(agentId)
    if (!context || !context.sandbox) {
      return
    }

    const log = (msg: string) => this.log(agentId, msg)
    const logErr = (msg: string) => this.logError(agentId, msg)
    const sandbox = context.sandbox

    try {
      // Check for stale tasks first
      context.state.status = 'claiming'
      this.emitStateChange(context.state)
      await this.reclaimStaleTasks(agentId)

      // Work loop - keep claiming and completing tasks until none left
      let tasksCompleted = 0
      while (true) {
        // Try to claim a task from the database queue
        context.state.status = 'claiming'
        this.emitStateChange(context.state)

        const task = await this.claimTaskFromQueue(sandbox, agentId)
        if (!task) {
          log(`No more tasks to work on. Completed ${tasksCompleted} task(s).`)
          break
        }

        // Update state with current task
        context.state.currentTask = task.title
        context.state.currentTaskId = task.id
        context.state.status = 'working'
        context.currentTaskItem = task
        this.emitStateChange(context.state)

        // Emit task started event
        this.emit('taskStart', { taskId: task.id, agentId })

        // Work on the task
        const success = await this.workOnTask(sandbox, agentId, task)

        // Mark task as done
        if (success) {
          context.state.status = 'completing'
          this.emitStateChange(context.state)
          await this.completeTaskInDb(agentId, task)
          tasksCompleted++
          log(`Completed task ${tasksCompleted}: ${task.title}`)
        } else {
          logErr(`Failed to complete task: ${task.title}`)
          // Mark task as failed in the database
          taskQueue.failTask(task.id, agentId, 'Claude Code execution failed')
          // Emit task failed event
          this.emit('taskFail', { taskId: task.id, agentId, error: 'Claude Code execution failed' })
        }

        // Brief pause before next task
        await new Promise(resolve => setTimeout(resolve, 1000))
      }

      context.state.currentTask = null
      context.state.currentTaskId = null
      context.state.status = 'idle'
      context.currentTaskItem = null
      this.emitStateChange(context.state)
      log('Agent finished')

    } catch (error: any) {
      const errorMessage = error.message || String(error)
      this.logError(agentId, `Error: ${errorMessage}`)

      // Also emit the full error to the terminal so user can see it
      const fullError = `\n\n=== AGENT ERROR ===\n${errorMessage}\n${error.stack || ''}\n==================\n`
      this.emitOutput(agentId, fullError)
      context.outputBuffer.append(fullError)

      // If there's a current task, mark it as failed
      if (context.currentTaskItem) {
        taskQueue.failTask(context.currentTaskItem.id, agentId, errorMessage)
        this.emit('taskFail', { taskId: context.currentTaskItem.id, agentId, error: errorMessage })
      }

      context.state.status = 'error'
      context.state.error = errorMessage
      this.emitStateChange(context.state)
    }
  }

  // ==========================================================================
  // Event Emission and Logging
  // ==========================================================================

  private emitOutput(agentId: number, data: string): void {
    this.emit('output', agentId, data)
  }

  private emitStateChange(state: AgentState): void {
    state.lastUpdate = new Date()
    this.emit('stateChange', { ...state })
  }

  private log(agentId: number, msg: string): void {
    const message = `[Agent ${agentId}] ${msg}`
    console.log(message)
    this.emitOutput(agentId, message + '\n')
  }

  private logError(agentId: number, msg: string): void {
    const message = `[Agent ${agentId}] ${msg}`
    console.error(message)
    this.emitOutput(agentId, message + '\n')
  }
}

// ============================================================================
// Utility function to get config from environment
// ============================================================================

export function getConfig(): Config {
  return {
    repo: process.env.GITHUB_REPO!,
    token: process.env.GITHUB_TOKEN!,
    numAgents: parseInt(process.env.NUM_AGENTS || '3'),
    staleThresholdMs: parseInt(process.env.STALE_THRESHOLD_MS || '1800000'), // 30 min default
  }
}
