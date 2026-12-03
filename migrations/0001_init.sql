-- Migration: 0001_init.sql
-- BOMB TYPE: Programmer Edition initial D1 schema

CREATE TABLE IF NOT EXISTS leaderboard (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  squad TEXT NOT NULL,
  lang TEXT NOT NULL CHECK (lang IN ('th', 'en')),
  bombs_defused INTEGER NOT NULL DEFAULT 0,
  wpm REAL NOT NULL DEFAULT 0,
  accuracy REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_rank
  ON leaderboard (bombs_defused DESC, wpm DESC);

CREATE INDEX IF NOT EXISTS idx_leaderboard_lang_rank
  ON leaderboard (lang, bombs_defused DESC, wpm DESC);

CREATE INDEX IF NOT EXISTS idx_leaderboard_squad
  ON leaderboard (squad);

CREATE TABLE IF NOT EXISTS phrases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lang TEXT NOT NULL CHECK (lang IN ('th', 'en')),
  tier INTEGER NOT NULL CHECK (tier >= 1),
  text TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_phrases_lang_tier
  ON phrases (lang, tier);
