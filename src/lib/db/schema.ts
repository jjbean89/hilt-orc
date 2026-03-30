import { getDb } from './client'

const SCHEMA_VERSION = 1

/**
 * Initialize the database schema
 * Creates tables if they don't exist and runs migrations
 */
export function initializeSchema(): void {
  const db = getDb()

  // Create schema version table
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_version (
      version INTEGER PRIMARY KEY,
      applied_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `)

  // Check current version
  const row = db.prepare('SELECT MAX(version) as version FROM schema_version').get() as { version: number | null }
  const currentVersion = row?.version || 0

  if (currentVersion < SCHEMA_VERSION) {
    console.log(`[DB] Running migrations from version ${currentVersion} to ${SCHEMA_VERSION}`)
    runMigrations(currentVersion)
  } else {
    console.log(`[DB] Schema is up to date (version ${currentVersion})`)
  }
}

/**
 * Run migrations from currentVersion to SCHEMA_VERSION
 */
function runMigrations(currentVersion: number): void {
  const db = getDb()

  // Migration v1: Initial schema
  if (currentVersion < 1) {
    console.log('[DB] Applying migration v1: Initial schema')

    db.exec(`
      -- Core task table
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        original_prompt TEXT NOT NULL,
        refined_prompt TEXT,
        status TEXT NOT NULL DEFAULT 'draft',
        priority INTEGER DEFAULT 50,
        mode TEXT DEFAULT 'quick',
        claimed_by INTEGER,
        claimed_at TEXT,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
        completed_at TEXT,
        estimated_complexity TEXT,
        files_touched TEXT,
        error TEXT,
        retry_count INTEGER DEFAULT 0
      );

      -- Task dependencies (DAG)
      CREATE TABLE IF NOT EXISTS task_dependencies (
        task_id TEXT NOT NULL,
        depends_on_task_id TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (task_id, depends_on_task_id),
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE,
        FOREIGN KEY (depends_on_task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );

      -- Clarification conversation
      CREATE TABLE IF NOT EXISTS clarifications (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );

      -- Technical requirements extracted by AI
      CREATE TABLE IF NOT EXISTS task_requirements (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        requirement TEXT NOT NULL,
        is_completed INTEGER DEFAULT 0,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );

      -- Agent assignment history
      CREATE TABLE IF NOT EXISTS agent_assignments (
        id TEXT PRIMARY KEY,
        task_id TEXT NOT NULL,
        agent_id INTEGER NOT NULL,
        assigned_at TEXT DEFAULT CURRENT_TIMESTAMP,
        released_at TEXT,
        release_reason TEXT,
        FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
      );

      -- Indexes for common queries
      CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
      CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks(priority DESC);
      CREATE INDEX IF NOT EXISTS idx_tasks_claimed_by ON tasks(claimed_by);
      CREATE INDEX IF NOT EXISTS idx_tasks_created_at ON tasks(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_deps_task ON task_dependencies(task_id);
      CREATE INDEX IF NOT EXISTS idx_deps_depends ON task_dependencies(depends_on_task_id);
      CREATE INDEX IF NOT EXISTS idx_clarifications_task ON clarifications(task_id);
      CREATE INDEX IF NOT EXISTS idx_requirements_task ON task_requirements(task_id);
      CREATE INDEX IF NOT EXISTS idx_assignments_task ON agent_assignments(task_id);
      CREATE INDEX IF NOT EXISTS idx_assignments_agent ON agent_assignments(agent_id);
    `)

    // Record migration
    db.prepare('INSERT INTO schema_version (version) VALUES (?)').run(1)
    console.log('[DB] Migration v1 complete')
  }

  // Future migrations would go here:
  // if (currentVersion < 2) { ... }
}

/**
 * Reset the database (drop all tables)
 * WARNING: This deletes all data!
 */
export function resetDatabase(): void {
  const db = getDb()

  console.log('[DB] Resetting database...')

  db.exec(`
    DROP TABLE IF EXISTS agent_assignments;
    DROP TABLE IF EXISTS task_requirements;
    DROP TABLE IF EXISTS clarifications;
    DROP TABLE IF EXISTS task_dependencies;
    DROP TABLE IF EXISTS tasks;
    DROP TABLE IF EXISTS schema_version;
  `)

  console.log('[DB] Database reset complete')
}

export default initializeSchema
