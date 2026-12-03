-- Migration: 0002_settings.sql
-- Live game timer & difficulty settings managed from /admin

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
