import 'dotenv/config'
import { Sandbox } from 'e2b'

async function main() {
  console.log('Creating Claude Code sandbox...')

  const sandbox = await Sandbox.create('claude', {
    envs: { ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY! },
    timeoutMs: 300_000, // 5 minutes
  })

  console.log('✓ Sandbox created:', sandbox.sandboxId)

  const result = await sandbox.commands.run(
    'claude --dangerously-skip-permissions -p "Create a hello world HTTP server in Go"',
    { onStdout: (data) => process.stdout.write(data) }
  )

  console.log('\n✓ Task completed')
  await sandbox.kill()
  console.log('✓ Sandbox closed')
}

main().catch(console.error)
