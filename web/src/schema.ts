// Each entry is one migration. Never edit an old one: add a new entry.
export const MIGRATIONS: string[] = [
  `
CREATE TABLE meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE workout_catalogue(
  id INTEGER PRIMARY KEY, title TEXT NOT NULL UNIQUE, minutes INTEGER NOT NULL, level INTEGER,
  load_type TEXT NOT NULL, main_goal TEXT NOT NULL DEFAULT '', also_helps TEXT NOT NULL DEFAULT '',
  body_focus TEXT NOT NULL DEFAULT '', why_it_helps_me TEXT NOT NULL DEFAULT '',
  equipment TEXT NOT NULL DEFAULT 'mat', basis TEXT NOT NULL DEFAULT 'my log',
  favourite INTEGER NOT NULL DEFAULT 0, dislike INTEGER NOT NULL DEFAULT 0, avoid INTEGER NOT NULL DEFAULT 0,
  tags_confirmed INTEGER NOT NULL DEFAULT 0, my_rating INTEGER);
CREATE TABLE plan(id INTEGER PRIMARY KEY, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL, source TEXT NOT NULL);
CREATE TABLE plan_phase(id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL, name TEXT NOT NULL, start_date TEXT NOT NULL, end_date TEXT NOT NULL);
CREATE TABLE plan_slot(
  id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL, date TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
  kind TEXT NOT NULL, catalogue_id INTEGER, routine TEXT, reason TEXT NOT NULL DEFAULT '',
  alt_catalogue_id INTEGER, swapped_to INTEGER, status TEXT NOT NULL DEFAULT 'planned', note TEXT);
CREATE INDEX plan_slot_date ON plan_slot(date);
CREATE TABLE session(
  id INTEGER PRIMARY KEY, date TEXT NOT NULL, catalogue_id INTEGER, title TEXT NOT NULL, slot_id INTEGER,
  duration_s INTEGER, calories INTEGER, avg_hr INTEGER, pct_below REAL, pct_in REAL, pct_above REAL,
  effort INTEGER, pain INTEGER, pain_area TEXT, note TEXT, source TEXT NOT NULL DEFAULT 'manual', created_at TEXT NOT NULL);
CREATE INDEX session_date ON session(date);
CREATE TABLE lift_set(
  id INTEGER PRIMARY KEY, date TEXT NOT NULL, routine TEXT NOT NULL, exercise TEXT NOT NULL, set_no INTEGER NOT NULL,
  weight_kg REAL NOT NULL, reps INTEGER NOT NULL, lowering_s REAL, pause_s REAL, reps_left INTEGER, created_at TEXT NOT NULL);
CREATE INDEX lift_set_ex ON lift_set(exercise, date);
CREATE TABLE body(date TEXT PRIMARY KEY, weight_kg REAL, waist_cm REAL);
CREATE TABLE scorecard_day(
  date TEXT PRIMARY KEY, yoga INTEGER NOT NULL DEFAULT 0, protein INTEGER NOT NULL DEFAULT 0,
  food_logged INTEGER NOT NULL DEFAULT 0, walk INTEGER NOT NULL DEFAULT 0, bedtime INTEGER NOT NULL DEFAULT 0);
`,
  `
CREATE TABLE protein_entry(id INTEGER PRIMARY KEY, date TEXT NOT NULL, grams INTEGER NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE walk(id INTEGER PRIMARY KEY, date TEXT NOT NULL, minutes INTEGER NOT NULL, created_at TEXT NOT NULL);
-- One row per night, keyed by the morning you woke up. bed and wake are local times, YYYY-MM-DDTHH:MM.
CREATE TABLE sleep_night(date TEXT PRIMARY KEY, bed TEXT, wake TEXT, minutes INTEGER, deep_min INTEGER, rem_min INTEGER, awake_min INTEGER, source TEXT NOT NULL DEFAULT 'manual');
-- Daily totals read from Health Connect.
CREATE TABLE health_day(date TEXT PRIMARY KEY, protein_g REAL, kcal REAL, steps INTEGER);
CREATE TABLE hr_track(session_id INTEGER PRIMARY KEY, max_hr INTEGER, samples TEXT NOT NULL);
`,
];
export const TABLES = ['meta', 'workout_catalogue', 'plan', 'plan_phase', 'plan_slot', 'session', 'lift_set', 'body', 'scorecard_day', 'protein_entry', 'walk', 'sleep_night', 'health_day', 'hr_track'];
