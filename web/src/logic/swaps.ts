import type { Workout, Load } from '../types';

export const LOAD_RANK: Record<Load, number> = { 'add-on': 0, easy: 1, medium: 2, hard: 3 };
export const AREAS = ['shoulders', 'back', 'knees', 'hips', 'core', 'legs', 'arms', 'chest'];
const ALIAS: Record<string, RegExp> = {
  shoulders: /shoulder|upper body/, back: /back|upper body/, knees: /knee/, hips: /hip|glute/,
  core: /core|abs|trunk/, legs: /leg|quad|thigh|hamstring|calves|glute/, arms: /arm|biceps|triceps|upper body/, chest: /chest|upper body/,
};
/** True when a workout is focused on a body area. Full-body workouts do not count. */
export const hitsArea = (w: Workout, area: string) => (ALIAS[area] ?? new RegExp(area)).test(w.body_focus);
/** Blood flow restriction workouts need cuffs: "cuffs optional" ones do not. */
export const needsCuffs = (w: Workout) => /(^|; )cuffs$/.test(w.equipment);

export interface Rules { injuries: string[]; cuffsOn: boolean; }
export const allowed = (w: Workout, r: Rules) =>
  !w.avoid && (r.cuffsOn || !needsCuffs(w)) && !r.injuries.some(a => hitsArea(w, a));

const distance = (x: Workout) => (y: Workout) =>
  (y.main_goal === x.main_goal ? 0 : 10) + Math.abs(LOAD_RANK[y.load_type] - LOAD_RANK[x.load_type]) * 2 +
  Math.abs(y.minutes - x.minutes) / 20 + (y.dislike ? 5 : 0) - (y.favourite ? 0.5 : 0);

function best(lib: Workout[], x: Workout, ok: (y: Workout) => boolean) {
  const d = distance(x);
  return lib.filter(y => y.id !== x.id && ok(y)).sort((a, b) => d(a) - d(b) || a.title.localeCompare(b.title))[0];
}

/** Level 5 workouts are held back for the first four weeks of a plan. */
const tooSoon = (w: Workout, planWeek: number | null) => planWeek !== null && planWeek < 4 && w.level === 5;

/** An easier and a shorter stand-in for a planned workout. Either may not exist. */
export function swaps(lib: Workout[], x: Workout, r: Rules, planWeek: number | null) {
  const ok = (y: Workout) => allowed(y, r) && !tooSoon(y, planWeek) && y.load_type !== 'add-on' &&
    LOAD_RANK[y.load_type] <= LOAD_RANK[x.load_type];
  const easier = best(lib, x, y => ok(y) && y.level !== null && y.level < (x.level ?? 2));
  const shorter = best(lib, x, y => ok(y) && y.id !== easier?.id && y.minutes < x.minutes);
  return { easier, shorter };
}

/** "Better choices like this" on a workout page: same goal, one step easier, harder or shorter. */
export function alternatives(lib: Workout[], x: Workout, r: Rules) {
  const same = (y: Workout) => allowed(y, r) && y.main_goal === x.main_goal;
  return {
    easier: best(lib, x, y => same(y) && y.level !== null && x.level !== null && y.level < x.level),
    harder: best(lib, x, y => same(y) && y.level !== null && y.level > (x.level ?? 0)),
    shorter: best(lib, x, y => same(y) && y.minutes < x.minutes),
  };
}

export const underTwenty = (lib: Workout[], r: Rules, planWeek: number | null) =>
  lib.filter(w => w.minutes < 20 && allowed(w, r) && !tooSoon(w, planWeek))
    .sort((a, b) => LOAD_RANK[a.load_type] % 3 - LOAD_RANK[b.load_type] % 3 || a.minutes - b.minutes);

export const gentle = (lib: Workout[], r: Rules) =>
  lib.filter(w => w.load_type === 'easy' && allowed(w, r)).sort((a, b) => (a.level ?? 3) - (b.level ?? 3) || a.minutes - b.minutes).slice(0, 4);
