import Database from 'better-sqlite3'
import path from 'path'

// Database file location
const DB_PATH = process.env.TASK_DB_PATH || path.join(process.cwd(), 'data', 'tasks.db')

// Singleton instance stored in globalThis to persist across hot reloads
declare global {
  var __db: Database.Database | undefined
}

/**
 * Get the SQLite database instance (singleton)
 */
export function getDb(): Database.Database {
  if (!globalThis.__db) {
    // Ensure data directory exists
    const fs = require('fs')
    const dir = path.dirname(DB_PATH)
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true })
    }

    // Create database connection
    globalThis.__db = new Database(DB_PATH)

    // Enable foreign keys and WAL mode for better concurrency
    globalThis.__db.pragma('foreign_keys = ON')
    globalThis.__db.pragma('journal_mode = WAL')

    console.log('[DB] Connected to SQLite database at:', DB_PATH)
  }

  return globalThis.__db
}

/**
 * Close the database connection
 */
export function closeDb(): void {
  if (globalThis.__db) {
    globalThis.__db.close()
    globalThis.__db = undefined
    console.log('[DB] Database connection closed')
  }
}

/**
 * Run a function within a transaction
 */
export function transaction<T>(fn: () => T): T {
  const db = getDb()
  return db.transaction(fn)()
}

export default getDb
