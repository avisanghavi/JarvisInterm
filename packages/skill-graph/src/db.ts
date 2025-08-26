import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const dbPath = path.join(process.cwd(), "var", "cache", "skill-graph.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db: Database.Database = new Database(dbPath);

db.exec(`
CREATE TABLE IF NOT EXISTS skills (
  id TEXT PRIMARY KEY,
  platform TEXT,
  goal TEXT,
  version INTEGER,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS selectors (
  id TEXT PRIMARY KEY,
  skill_id TEXT,
  step_idx INTEGER,
  prefer TEXT,
  fallbacks_json TEXT,
  success_rate REAL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS repairs (
  id TEXT PRIMARY KEY,
  from_selector_id TEXT,
  to_selector_id TEXT,
  reason TEXT,
  confidence REAL,
  last_used_at TEXT
);
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  skill_id TEXT,
  status TEXT,
  started_at TEXT,
  ended_at TEXT,
  steps_ok INTEGER,
  steps_failed INTEGER,
  drift_detected INTEGER,
  p95_ms REAL
);
`); 