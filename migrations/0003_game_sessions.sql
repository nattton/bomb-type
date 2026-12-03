-- Migration: 0003_game_sessions.sql
-- One-time server-issued game sessions for anti-cheat score verification

CREATE TABLE IF NOT EXISTS game_sessions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  squad TEXT NOT NULL,
  lang TEXT NOT NULL CHECK (lang IN ('th', 'en')),
  started_at INTEGER NOT NULL,
  initial_seconds REAL NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_game_sessions_started_at
  ON game_sessions (started_at);
