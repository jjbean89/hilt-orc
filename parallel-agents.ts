import 'dotenv/config'
import { Sandbox } from 'e2b'

interface Config {
  repo: string
  token: string
  numAgents: number
  staleThresholdMs: number
}

interface ClaimResult {
  success: boolean
  taskName: string | null
  taskContent: string | null
}

function getConfig(): Config {
  return {
    repo: process.env.GITHUB_REPO!,
    token: process.env.GITHUB_TOKEN!,
    numAgents: parseInt(process.env.NUM_AGENTS || '3'),
    staleThresholdMs: parseInt(process.env.STALE_THRESHOLD_MS || '1800000'), // 30 min default
  }
}

async function setupSandbox(sandbox: Sandbox, config: Config, agentId: number): Promise<boolean> {
  const log = (msg: string) => console.log(`[Agent ${agentId}] ${msg}`)
  const logErr = (msg: string) => console.error(`[Agent ${agentId}] ${msg}`)

  // Wait a moment for sandbox to be fully ready
  await new Promise(resolve => setTimeout(resolve, 2000))

  // Configure git
  log('Configuring git...')
  await sandbox.commands.run(
    `git config --global user.email "bot-${agentId}@e2b.dev" && git config --global user.name "E2B Bot ${agentId}"`,
    { timeoutMs: 30_000 }
  )

  // Clone repo
  log('Cloning repo...')
  const cloneResult = await sandbox.commands.run(
    `git clone https://x-access-token:${config.token}@github.com/${config.repo}.git /home/user/repo 2>&1`,
    { timeoutMs: 60_000 }
  )
  if (cloneResult.exitCode !== 0) {
    logErr(`Clone failed: ${cloneResult.stderr}`)
    return false
  }

  // Ensure tasks directories exist
  await sandbox.commands.run(
    `cd /home/user/repo && mkdir -p tasks/pending tasks/in_progress tasks/done`,
    { timeoutMs: 10_000 }
  )

  // Install gh CLI (check if already installed first)
  log('Installing GitHub CLI...')
  const checkGh = await sandbox.commands.run('which gh || true', { timeoutMs: 5_000 })
  const ghInstalled = checkGh.stdout.trim().length > 0

  if (!ghInstalled) {
    log('gh not found, installing...')
    const installResult = await sandbox.commands.run(
      `curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg | sudo dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg 2>/dev/null \
      && sudo chmod go+r /usr/share/keyrings/githubcli-archive-keyring.gpg \
      && echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | sudo tee /etc/apt/sources.list.d/github-cli.list > /dev/null \
      && sudo apt update -qq \
      && sudo apt install gh -y -qq 2>&1`,
      { timeoutMs: 180_000 }
    )
    if (installResult.exitCode !== 0) {
      logErr(`gh install failed: ${installResult.stdout} ${installResult.stderr}`)
      return false
    }
    log('GitHub CLI installed')
  } else {
    log('GitHub CLI already installed')
  }

  // gh CLI will use GITHUB_TOKEN env var automatically, just verify it works
  log('Verifying GitHub CLI auth...')
  const authCheck = await sandbox.commands.run('gh auth status 2>&1 || true', { timeoutMs: 30_000 })
  log(`gh auth status: ${authCheck.stdout.trim().split('\n')[0]}`)

  log('Setup complete')
  return true
}

async function reclaimStaleTasks(sandbox: Sandbox, config: Config, agentId: number): Promise<void> {
  const log = (msg: string) => console.log(`[Agent ${agentId}] ${msg}`)

  // Check for stale tasks in in_progress
  const inProgressResult = await sandbox.commands.run(
    `cd /home/user/repo && ls tasks/in_progress/ 2>/dev/null || echo ""`,
    { timeoutMs: 10_000 }
  )

  const tasks = inProgressResult.stdout.trim().split('\n').filter(Boolean)

  for (const task of tasks) {
    // Get the commit time of when this task was claimed
    const timeResult = await sandbox.commands.run(
      `cd /home/user/repo && git log -1 --format="%ct" -- "tasks/in_progress/${task}" 2>/dev/null || echo "0"`,
      { timeoutMs: 10_000 }
    )

    const commitTime = parseInt(timeResult.stdout.trim()) * 1000
    const now = Date.now()

    if (commitTime > 0 && (now - commitTime) > config.staleThresholdMs) {
      log(`Found stale task: ${task} (claimed ${Math.round((now - commitTime) / 60000)} min ago)`)

      // Move back to pending
      const reclaimResult = await sandbox.commands.run(
        `cd /home/user/repo && \
         git pull origin main && \
         mv "tasks/in_progress/${task}" "tasks/pending/${task}" && \
         git add -A && \
         git commit -m "Reclaim stale task: ${task}" && \
         git push origin main 2>&1`,
        { timeoutMs: 30_000 }
      )

      if (reclaimResult.exitCode === 0) {
        log(`Reclaimed stale task: ${task}`)
      }
    }
  }
}

async function claimTask(sandbox: Sandbox, agentId: number): Promise<ClaimResult> {
  const log = (msg: string) => console.log(`[Agent ${agentId}] ${msg}`)

  // Pull latest
  await sandbox.commands.run('cd /home/user/repo && git pull origin main 2>&1', { timeoutMs: 30_000 })

  // List pending tasks
  const pendingResult = await sandbox.commands.run(
    `cd /home/user/repo && ls tasks/pending/ 2>/dev/null || echo ""`,
    { timeoutMs: 10_000 }
  )

  const tasks = pendingResult.stdout.trim().split('\n').filter(Boolean)

  if (tasks.length === 0) {
    log('No pending tasks')
    return { success: false, taskName: null, taskContent: null }
  }

  log(`Found ${tasks.length} pending task(s): ${tasks.join(', ')}`)

  // Try to claim each task until one succeeds
  for (const task of tasks) {
    log(`Attempting to claim: ${task}`)

    const claimResult = await sandbox.commands.run(
      `cd /home/user/repo && \
       mv "tasks/pending/${task}" "tasks/in_progress/${task}" && \
       git add -A && \
       git commit -m "Agent ${agentId} claiming: ${task}" && \
       git push origin main 2>&1`,
      { timeoutMs: 30_000 }
    )

    if (claimResult.exitCode === 0) {
      log(`Successfully claimed: ${task}`)

      // Read task content
      const contentResult = await sandbox.commands.run(
        `cat "/home/user/repo/tasks/in_progress/${task}"`,
        { timeoutMs: 10_000 }
      )

      return {
        success: true,
        taskName: task,
        taskContent: contentResult.stdout,
      }
    }

    log(`Failed to claim ${task}, trying next...`)
    // Reset and try next task
    await sandbox.commands.run('cd /home/user/repo && git reset --hard origin/main 2>&1', { timeoutMs: 10_000 })
    await sandbox.commands.run('cd /home/user/repo && git pull origin main 2>&1', { timeoutMs: 30_000 })
  }

  return { success: false, taskName: null, taskContent: null }
}

async function workOnTask(
  sandbox: Sandbox,
  agentId: number,
  taskName: string,
  taskContent: string
): Promise<boolean> {
  const log = (msg: string) => console.log(`[Agent ${agentId}] ${msg}`)
  const logErr = (msg: string) => console.error(`[Agent ${agentId}] ${msg}`)

  // Pull latest main to get other agents' completed work
  log('Pulling latest changes...')
  await sandbox.commands.run(
    `cd /home/user/repo && git pull origin main 2>&1`,
    { timeoutMs: 30_000 }
  )

  // Build prompt and write to file (avoids bash escaping issues)
  const prompt = `You are working on the following task:

${taskContent}

Please implement this task. Create or modify the necessary files.
When done, make sure all changes are saved.`

  // Write prompt to a temp file to avoid shell escaping issues
  await sandbox.files.write('/tmp/prompt.txt', prompt)

  log('Running Claude Code...')
  const claudeResult = await sandbox.commands.run(
    `cd /home/user/repo && cat /tmp/prompt.txt | claude --dangerously-skip-permissions -p -`,
    {
      timeoutMs: 300_000,
      onStdout: (data) => { process.stdout.write(`[Agent ${agentId}] ${data}`) },
      onStderr: (data) => { process.stderr.write(`[Agent ${agentId}] ERR: ${data}`) },
    }
  )
  console.log(`\n[Agent ${agentId}] Claude exit code: ${claudeResult.exitCode}`)

  // Check for changes
  const status = await sandbox.commands.run(
    `cd /home/user/repo && git status --porcelain`,
    { timeoutMs: 10_000 }
  )

  if (!status.stdout.trim()) {
    log('No changes made by Claude')
    return false
  }

  // Commit changes
  const commitMsg = `Complete task: ${taskName}`
  const commitResult = await sandbox.commands.run(
    `cd /home/user/repo && git add -A && git commit -m "${commitMsg}" 2>&1`,
    { timeoutMs: 30_000 }
  )
  log(`Commit result: ${commitResult.stdout}`)

  // Push directly to main (with retry on conflict)
  log('Pushing to main...')
  let pushAttempts = 0
  const maxAttempts = 3

  while (pushAttempts < maxAttempts) {
    pushAttempts++

    // Pull latest before pushing to handle concurrent pushes
    await sandbox.commands.run(
      `cd /home/user/repo && git pull --rebase origin main 2>&1`,
      { timeoutMs: 30_000 }
    )

    const pushResult = await sandbox.commands.run(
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
      logErr(`Push failed after ${maxAttempts} attempts: ${pushResult.stdout} ${pushResult.stderr}`)
      return false
    }
  }

  return true
}

async function completeTask(sandbox: Sandbox, agentId: number, taskName: string): Promise<void> {
  const log = (msg: string) => console.log(`[Agent ${agentId}] ${msg}`)

  // Switch back to main and pull
  await sandbox.commands.run('cd /home/user/repo && git checkout main && git pull origin main 2>&1', { timeoutMs: 30_000 })

  // Move task to done
  const moveResult = await sandbox.commands.run(
    `cd /home/user/repo && \
     mv "tasks/in_progress/${taskName}" "tasks/done/${taskName}" && \
     git add -A && \
     git commit -m "Complete: ${taskName}" && \
     git push origin main 2>&1`,
    { timeoutMs: 30_000 }
  )

  if (moveResult.exitCode === 0) {
    log(`Task moved to done: ${taskName}`)
  } else {
    log(`Failed to move task to done (may have conflict): ${moveResult.stdout}`)
  }
}

async function runAgent(agentId: number, config: Config): Promise<void> {
  const log = (msg: string) => console.log(`[Agent ${agentId}] ${msg}`)
  const logErr = (msg: string) => console.error(`[Agent ${agentId}] ${msg}`)

  log('Starting...')

  const sandbox = await Sandbox.create('claude', {
    envs: {
      ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!,
      GITHUB_TOKEN: config.token,
    },
    timeoutMs: 1800_000, // 30 minutes (longer for multiple tasks)
  })

  log(`Sandbox created: ${sandbox.sandboxId}`)

  try {
    // Setup sandbox (only once)
    const setupOk = await setupSandbox(sandbox, config, agentId)
    if (!setupOk) {
      logErr('Setup failed')
      return
    }

    // Check for stale tasks first
    await reclaimStaleTasks(sandbox, config, agentId)

    // Work loop - keep claiming and completing tasks until none left
    let tasksCompleted = 0
    while (true) {
      // Try to claim a task
      const claim = await claimTask(sandbox, agentId)
      if (!claim.success || !claim.taskName || !claim.taskContent) {
        log(`No more tasks to work on. Completed ${tasksCompleted} task(s).`)
        break
      }

      // Work on the task
      const success = await workOnTask(sandbox, agentId, claim.taskName, claim.taskContent)

      // Mark task as done
      if (success) {
        await completeTask(sandbox, agentId, claim.taskName)
        tasksCompleted++
        log(`Completed task ${tasksCompleted}: ${claim.taskName}`)
      } else {
        logErr(`Failed to complete task: ${claim.taskName}`)
        // Move task back to pending so another agent can try
        await sandbox.commands.run(
          `cd /home/user/repo && git checkout main && git pull origin main && mv "tasks/in_progress/${claim.taskName}" "tasks/pending/${claim.taskName}" && git add -A && git commit -m "Unclaim failed task: ${claim.taskName}" && git push origin main 2>&1`,
          { timeoutMs: 30_000 }
        )
      }

      // Brief pause before next task
      await new Promise(resolve => setTimeout(resolve, 1000))
    }

    log('Agent finished')
  } catch (error: unknown) {
    if (error instanceof Error) {
      logErr(`Error: ${error.message}`)
      if ('result' in error) {
        const result = (error as { result?: { stdout?: string; stderr?: string } }).result
        logErr(`stdout: ${result?.stdout || 'none'}`)
        logErr(`stderr: ${result?.stderr || 'none'}`)
      }
    } else {
      logErr(`Error: ${error}`)
    }
  } finally {
    await sandbox.kill()
    log('Sandbox closed')
  }
}

async function runHarness(config: Config): Promise<void> {
  console.log(`\n=== Starting ${config.numAgents} parallel agents ===\n`)

  // Run all agents in parallel
  await Promise.all(
    Array.from({ length: config.numAgents }, (_, i) => runAgent(i + 1, config))
  )

  console.log('\n=== All agents completed ===\n')
}

async function runContinuousHarness(config: Config): Promise<void> {
  console.log('Starting continuous harness (Ctrl+C to stop)...\n')

  while (true) {
    await runHarness(config)

    // Check if there are more pending tasks
    const sandbox = await Sandbox.create('claude', {
      envs: {
        ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY!,
        GITHUB_TOKEN: config.token,
      },
      timeoutMs: 60_000,
    })

    try {
      await sandbox.commands.run(
        `git clone https://x-access-token:${config.token}@github.com/${config.repo}.git /home/user/repo 2>&1`,
        { timeoutMs: 60_000 }
      )

      const pendingResult = await sandbox.commands.run(
        `ls /home/user/repo/tasks/pending/ 2>/dev/null | wc -l`,
        { timeoutMs: 10_000 }
      )

      const pendingCount = parseInt(pendingResult.stdout.trim()) || 0

      if (pendingCount === 0) {
        console.log('No more pending tasks. Exiting.')
        await sandbox.kill()
        break
      }

      console.log(`\n${pendingCount} tasks remaining. Starting next batch...\n`)
    } finally {
      await sandbox.kill()
    }
  }
}

async function main() {
  const config = getConfig()
  const continuous = process.argv.includes('--continuous')

  if (continuous) {
    await runContinuousHarness(config)
  } else {
    await runHarness(config)
  }
}

main().catch(console.error)
