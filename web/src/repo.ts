// Every read and write of app data goes through here.
import { all, one, run, tx, lastId } from './db';
import type { Workout, Slot, Session, LiftSet } from './types';
import { now, today, addDays, diff } from './dates';
import { onTime, type Prefs, type Night } from './logic/sleep';
import type { DayPrefs } from './logic/dayplan';

let cache: Workout[] | null = null;
export const workouts = () => (cache ??= all<Workout>('SELECT * FROM workout_catalogue ORDER BY id'));
export const W = (id: number | null | undefined) => workouts().find(w => w.id === id);
export const byTitle = (t: string) => workouts().find(w => w.title === t);
export const clearCache = () => { cache = null; };

const FIELDS = ['title', 'minutes', 'level', 'load_type', 'main_goal', 'also_helps', 'body_focus', 'why_it_helps_me', 'equipment', 'basis', 'tags_confirmed'] as const;
/** Add a workout, or edit one when `id` is given. Returns an error message, or null. */
export function saveWorkout(w: Partial<Workout>, id?: number): string | null {
  const title = (w.title ?? '').trim();
  if (!title) return 'Give it a title.';
  if (!(Number(w.minutes) > 0)) return 'Minutes must be more than 0.';
  const clash = byTitle(title);
  if (clash && clash.id !== id) return 'You already have a workout with that title.';
  const v = { ...w, title };
  const keys = FIELDS.filter(k => v[k] !== undefined);
  if (id) run(`UPDATE workout_catalogue SET ${keys.map(k => k + '=?').join(',')} WHERE id=?`, [...keys.map(k => v[k]), id]);
  else run(`INSERT INTO workout_catalogue(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})`, keys.map(k => v[k]));
  cache = null;
  return null;
}
export function setFlag(id: number, k: 'favourite' | 'dislike' | 'avoid' | 'my_rating', v: number | null) {
  tx(() => {
    run(`UPDATE workout_catalogue SET ${k}=? WHERE id=?`, [v, id]);
    if (v && k === 'favourite') run('UPDATE workout_catalogue SET dislike=0 WHERE id=?', [id]);
    if (v && k === 'dislike') run('UPDATE workout_catalogue SET favourite=0 WHERE id=?', [id]);
  });
  cache = null;
}

export function meta<T>(k: string, fallback: T): T {
  const r = one<{ value: string }>('SELECT value FROM meta WHERE key=?', [k]);
  return r ? JSON.parse(r.value) : fallback;
}
export const setMeta = (k: string, v: unknown) =>
  run('INSERT INTO meta(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [k, JSON.stringify(v)]);
export const rules = () => ({ injuries: meta<string[]>('injuries', []), cuffsOn: meta('cuffs_on', false) });

// ---- plan ----
export interface Plan { id: number; name: string; start_date: string; end_date: string; }
export const plan = () => one<Plan>('SELECT * FROM plan ORDER BY id DESC LIMIT 1');
export const phaseOn = (d: string) => one<{ name: string; start_date: string; end_date: string }>('SELECT * FROM plan_phase WHERE start_date<=? AND end_date>=?', [d, d]);
export const slotsOn = (d: string) => all<Slot>('SELECT * FROM plan_slot WHERE date=? ORDER BY position', [d]);
export const slot = (id: number) => one<Slot>('SELECT * FROM plan_slot WHERE id=?', [id]);
/** Day number within the plan (0 = first day), or null outside it. */
export function planDay(d: string): number | null {
  const p = plan();
  return p && d >= p.start_date && d <= p.end_date ? diff(d, p.start_date) : null;
}
export const planWeek = (d: string) => { const n = planDay(d); return n === null ? null : Math.floor(n / 7); };
export const setSwap = (slotId: number, wid: number | null) =>
  run('UPDATE plan_slot SET swapped_to=?, status=? WHERE id=?', [wid, wid ? 'swapped' : 'planned', slotId]);
export const setSlotWorkout = (slotId: number, wid: number, reason: string) =>
  run('UPDATE plan_slot SET catalogue_id=?, swapped_to=NULL, alt_catalogue_id=NULL, reason=?, status=? WHERE id=?', [wid, reason, 'planned', slotId]);
/** Swap everything planned on two dates. Logged sessions stay on the day they happened. */
export function swapDays(a: string, b: string) {
  tx(() => {
    run("UPDATE plan_slot SET date='tmp' WHERE date=?", [a]);
    run('UPDATE plan_slot SET date=? WHERE date=?', [a, b]);
    run("UPDATE plan_slot SET date=? WHERE date='tmp'", [b]);
  });
}

// ---- sessions ----
export const sessionsOn = (d: string) => all<Session>('SELECT * FROM session WHERE date=? ORDER BY id', [d]);
export const session = (id: number) => one<Session>('SELECT * FROM session WHERE id=?', [id]);
export interface NewSession { date: string; catalogue_id: number | null; title: string; slot_id?: number | null; duration_s?: number | null; effort?: number | null; }
/** Saves a session. A repeat with the same date, title and duration updates the first one. */
export function logSession(s: NewSession): number {
  const dur = s.duration_s && s.duration_s >= 60 ? s.duration_s : null; // under a minute is not a session length
  const dup = one<{ id: number }>('SELECT id FROM session WHERE date=? AND title=? AND duration_s IS ?', [s.date, s.title, dur]);
  return tx(() => {
    if (dup) { run('UPDATE session SET effort=?, slot_id=COALESCE(?,slot_id) WHERE id=?', [s.effort ?? null, s.slot_id ?? null, dup.id]); return dup.id; }
    run('INSERT INTO session(date,catalogue_id,title,slot_id,duration_s,effort,source,created_at) VALUES(?,?,?,?,?,?,?,?)',
      [s.date, s.catalogue_id, s.title, s.slot_id ?? null, dur, s.effort ?? null, 'manual', now().toISOString()]);
    const id = lastId();
    if (s.slot_id) run("UPDATE plan_slot SET status='done' WHERE id=?", [s.slot_id]);
    return id;
  });
}
export function updateSession(id: number, p: Partial<Session>) {
  const keys = (['duration_s', 'calories', 'avg_hr', 'effort', 'pain', 'pain_area', 'note'] as const).filter(k => p[k] !== undefined);
  if (keys.length) run(`UPDATE session SET ${keys.map(k => k + '=?').join(',')} WHERE id=?`, [...keys.map(k => p[k]), id]);
}
export function deleteSession(id: number) {
  const s = session(id);
  tx(() => {
    run('DELETE FROM session WHERE id=?', [id]);
    if (s?.slot_id) run("UPDATE plan_slot SET status=CASE WHEN swapped_to IS NULL THEN 'planned' ELSE 'swapped' END WHERE id=?", [s.slot_id]);
  });
}
export interface Stats { times: number; last: string | null; avg_hr: number | null; kcal_min: number | null; effort: number | null; }
export function stats(): Map<number, Stats> {
  const rows = all<any>(`SELECT catalogue_id id, COUNT(*) times, MAX(date) last,
    AVG(CASE WHEN avg_hr>0 THEN avg_hr END) avg_hr, AVG(effort) effort,
    SUM(CASE WHEN calories>0 AND duration_s>0 THEN calories END)*60.0/SUM(CASE WHEN calories>0 AND duration_s>0 THEN duration_s END) kcal_min
    FROM session WHERE catalogue_id IS NOT NULL GROUP BY catalogue_id`);
  return new Map(rows.map(r => [r.id, r]));
}
export const notesFor = (wid: number) => all<Session>("SELECT * FROM session WHERE catalogue_id=? AND note IS NOT NULL AND note<>'' ORDER BY date DESC LIMIT 10", [wid]);
/** Body areas with pain above 3 logged in the last `days` days. */
export const painAreas = (days = 7) =>
  all<{ pain_area: string }>("SELECT DISTINCT pain_area FROM session WHERE pain>3 AND pain_area IS NOT NULL AND pain_area<>'' AND date>=?", [addDays(today(), -days)]).map(r => r.pain_area);
export const recentPain = (d: string) => one<Session>('SELECT * FROM session WHERE pain>3 AND date>=? AND date<? ORDER BY date DESC', [addDays(d, -2), d]);

// ---- weights ----
export const setsOn = (d: string, routine: string) => all<LiftSet>('SELECT * FROM lift_set WHERE date=? AND routine=? ORDER BY id', [d, routine]);
/** Earlier sessions for one exercise, newest first, each as its list of sets. */
export function liftHistory(exercise: string, before: string, n = 2): LiftSet[][] {
  const dates = all<{ date: string }>('SELECT DISTINCT date FROM lift_set WHERE exercise=? AND date<? ORDER BY date DESC LIMIT ?', [exercise, before, n]);
  return dates.map(d => all<LiftSet>('SELECT * FROM lift_set WHERE exercise=? AND date=? ORDER BY set_no', [exercise, d.date]));
}
export function addSet(s: Omit<LiftSet, 'id' | 'set_no'>): number {
  return tx(() => {
    const n = one<{ n: number }>('SELECT COUNT(*) n FROM lift_set WHERE date=? AND routine=? AND exercise=?', [s.date, s.routine, s.exercise])!.n;
    run('INSERT INTO lift_set(date,routine,exercise,set_no,weight_kg,reps,lowering_s,pause_s,reps_left,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      [s.date, s.routine, s.exercise, n + 1, s.weight_kg, s.reps, s.lowering_s, s.pause_s, s.reps_left, now().toISOString()]);
    return lastId();
  });
}
export const deleteSet = (id: number) => run('DELETE FROM lift_set WHERE id=?', [id]);

// ---- scorecard, streaks, body ----
export const SCORE_KEYS = ['yoga', 'protein', 'food_logged', 'walk', 'bedtime'] as const;
export type ScoreKey = typeof SCORE_KEYS[number];
/** A tick is earned by the data where there is any, or set by hand. */
export function score(d: string): Record<ScoreKey, boolean> {
  const r = one<any>('SELECT * FROM scorecard_day WHERE date=?', [d]) ?? {};
  const yoga = !!r.yoga || !!one('SELECT 1 FROM session WHERE date=? LIMIT 1', [d]);
  const p = sleepPrefs(), bed = night(addDays(d, 1))?.bed;
  return {
    yoga,
    protein: !!r.protein || proteinTotal(d).g >= proteinTarget(),
    food_logged: !!r.food_logged || (healthDay(d)?.kcal ?? 0) > 0,
    walk: !!r.walk || walkMinutes(d) >= WALK_GOAL,
    bedtime: !!r.bedtime || (!!p && !!bed && onTime(d, bed, p)),
  };
}
/** True when the tick was set by hand, not earned by data. */
export const manualTick = (d: string, k: ScoreKey) => !!one<any>('SELECT * FROM scorecard_day WHERE date=?', [d])?.[k];
export function toggleScore(d: string, k: ScoreKey) {
  const cur = one<any>('SELECT * FROM scorecard_day WHERE date=?', [d]);
  tx(() => {
    if (!cur) run('INSERT INTO scorecard_day(date) VALUES(?)', [d]);
    run(`UPDATE scorecard_day SET ${k}=? WHERE date=?`, [cur?.[k] ? 0 : 1, d]);
  });
}
export const dayScore = (d: string) => Object.values(score(d)).filter(Boolean).length;
export const weekScore = (mon: string) => [0, 1, 2, 3, 4, 5, 6].reduce((a, i) => a + dayScore(addDays(mon, i)), 0);
/** Every date with a logged session or weights set. */
export const doneDates = () => new Set(all<{ date: string }>('SELECT date FROM session UNION SELECT date FROM lift_set').map(r => r.date));

export interface Body { date: string; weight_kg: number | null; waist_cm: number | null; }
export const bodies = (n = 8) => all<Body>('SELECT * FROM body ORDER BY date DESC LIMIT ?', [n]);
export const saveBody = (b: Body) =>
  run('INSERT INTO body(date,weight_kg,waist_cm) VALUES(?,?,?) ON CONFLICT(date) DO UPDATE SET weight_kg=COALESCE(excluded.weight_kg,weight_kg), waist_cm=COALESCE(excluded.waist_cm,waist_cm)', [b.date, b.weight_kg, b.waist_cm]);
export const deleteBody = (d: string) => run('DELETE FROM body WHERE date=?', [d]);

// ---- daily habits: protein, walking, sleep ----
export const WALK_GOAL = 20;
export const proteinTarget = () => meta('protein_target', 120);
export interface HealthDay { date: string; protein_g: number | null; kcal: number | null; steps: number | null; }
export const healthDay = (d: string) => one<HealthDay>('SELECT * FROM health_day WHERE date=?', [d]);
export const saveHealthDay = (h: HealthDay) =>
  run('INSERT INTO health_day(date,protein_g,kcal,steps) VALUES(?,?,?,?) ON CONFLICT(date) DO UPDATE SET protein_g=excluded.protein_g, kcal=excluded.kcal, steps=excluded.steps', [h.date, h.protein_g, h.kcal, h.steps]);
export const proteinEntries = (d: string) => all<{ id: number; grams: number }>('SELECT id, grams FROM protein_entry WHERE date=? ORDER BY id', [d]);
/** One source per measurement: food read from Health Connect wins over grams added by hand. */
export function proteinTotal(d: string): { g: number; imported: boolean } {
  const h = healthDay(d);
  if (h?.protein_g) return { g: Math.round(h.protein_g), imported: true };
  return { g: proteinEntries(d).reduce((a, e) => a + e.grams, 0), imported: false };
}
export const addProtein = (d: string, grams: number) => run('INSERT INTO protein_entry(date,grams,created_at) VALUES(?,?,?)', [d, grams, now().toISOString()]);
export const deleteProtein = (id: number) => run('DELETE FROM protein_entry WHERE id=?', [id]);
export const walkMinutes = (d: string) => one<{ m: number }>('SELECT COALESCE(SUM(minutes),0) m FROM walk WHERE date=?', [d])!.m;
export const addWalk = (d: string, minutes: number) => run('INSERT INTO walk(date,minutes,created_at) VALUES(?,?,?)', [d, minutes, now().toISOString()]);
export const clearWalks = (d: string) => run('DELETE FROM walk WHERE date=?', [d]);

export const dayPrefs = () => meta<DayPrefs | null>('day_prefs', null);
export const sleepPrefs = (): Prefs | null => dayPrefs();
export const night = (d: string) => one<Night>('SELECT * FROM sleep_night WHERE date=?', [d]);
/** The `n` nights ending on the morning of `to`, oldest first, with gaps left out. */
export const nights = (to: string, n = 7) => all<Night>('SELECT * FROM sleep_night WHERE date>? AND date<=? ORDER BY date', [addDays(to, -n), to]);
export function saveNight(n: Partial<Night> & { date: string }) {
  const cur = night(n.date), m = { bed: null, wake: null, minutes: null, deep_min: null, rem_min: null, awake_min: null, source: 'manual', ...cur, ...n };
  if (m.bed && m.wake && n.minutes === undefined && m.source === 'manual') m.minutes = Math.round((new Date(m.wake).getTime() - new Date(m.bed).getTime()) / 60000);
  run('INSERT OR REPLACE INTO sleep_night(date,bed,wake,minutes,deep_min,rem_min,awake_min,source) VALUES(?,?,?,?,?,?,?,?)', [m.date, m.bed, m.wake, m.minutes, m.deep_min, m.rem_min, m.awake_min, m.source]);
}
export const deleteNight = (d: string) => run('DELETE FROM sleep_night WHERE date=?', [d]);

export const saveHr = (sessionId: number, avg: number, max: number, samples: number[][]) => tx(() => {
  run('UPDATE session SET avg_hr=? WHERE id=?', [avg, sessionId]);
  run('INSERT OR REPLACE INTO hr_track(session_id,max_hr,samples) VALUES(?,?,?)', [sessionId, max, JSON.stringify(samples)]);
});
export const hrTrack = (sessionId: number) => one<{ max_hr: number; samples: string }>('SELECT * FROM hr_track WHERE session_id=?', [sessionId]);
