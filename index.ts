import 'dotenv/config'
import { Sandbox } from '@e2b/code-interpreter'

async function main() {
  // Create a sandbox
  const sandbox = await Sandbox.create()
  console.log('✓ Sandbox created:', sandbox.sandboxId)

  // Execute Python code
  const execution = await sandbox.runCode('print("Hello from E2B!")')
  console.log('✓ Python output:', execution.logs.stdout.join('').trim())

  // List files in the root directory
  const files = await sandbox.files.list('/')
  console.log('✓ Root directory files:', files.map(f => f.name).join(', '))

  // Close the sandbox
  await sandbox.kill()
  console.log('✓ Sandbox closed')
}

main().catch(console.error)
