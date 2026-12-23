/* =========================================================
   SQLite Database Setup (TaskFlow — Task Management App)
   Uses Node.js built-in node:sqlite (DatabaseSync) so no
   native C++ compiler is needed on Windows/macOS/Linux.
   Requires Node.js >= 22.5.0.
   ========================================================= */

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");

const configuredPath = process.env.DB_PATH || "./data/tasks.db";
const dbFilePath = path.isAbsolute(configuredPath)
  ? configuredPath
  : path.join(__dirname, configuredPath);

// Ensure parent directory exists before opening SQLite file
const dbDir = path.dirname(dbFilePath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new DatabaseSync(dbFilePath);

// Enable WAL mode for better reliability across concurrent reads/writes
db.exec("PRAGMA journal_mode = WAL;");

// Create tasks table if it does not already exist
db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    due_date TEXT,
    priority TEXT NOT NULL DEFAULT 'Medium'
      CHECK (priority IN ('Low', 'Medium', 'High')),
    category TEXT NOT NULL DEFAULT 'General',
    completed INTEGER NOT NULL DEFAULT 0
      CHECK (completed IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Create helpful indexes for filtering and sorting
db.exec(`
  CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks (completed);
  CREATE INDEX IF NOT EXISTS idx_tasks_priority ON tasks (priority);
`);

module.exports = { db, dbFilePath };
