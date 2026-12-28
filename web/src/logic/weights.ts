import type { LiftSet } from '../types';

export interface Exercise { name: string; range: [number, number]; each: boolean; bodyweight?: boolean; areas: string[]; }
const ex = (name: string, lo: number, hi: number, each: boolean, areas: string[], bodyweight = false): Exercise =>
  ({ name, range: [lo, hi], each, areas, bodyweight });

export const EXERCISES: Record<string, Exercise> = Object.fromEntries([
  ex('One-arm row', 10, 20, true, ['back', 'arms']),
  // The plan gives no rep range for push-ups, so 8 to 20 is our working range.
  ex('Slow push-up', 8, 20, false, ['chest', 'shoulders', 'arms'], true),
  ex('Split squat', 8, 15, true, ['legs', 'knees', 'hips']),
  ex('Biceps curl', 8, 15, false, ['arms']),
  ex('Single-leg Romanian deadlift', 8, 15, true, ['legs', 'back', 'hips']),
  ex('Shoulder press', 8, 15, false, ['shoulders', 'arms']),
  ex('Slow squat', 12, 20, false, ['legs', 'knees', 'hips']),
  ex('Kettlebell triceps extension', 10, 20, false, ['arms', 'shoulders']),
].map(e => [e.name, e]));

export interface RoutineItem { exercise: string; sets: number; cue?: string; lowering?: number; }
export const ROUTINES: Record<string, { name: string; why: string; items: RoutineItem[] }> = {
  A: {
    name: 'Weights A', why: 'Rows give you the pulling work yoga misses, and split squats load your legs.',
    items: [
      { exercise: 'One-arm row', sets: 3 }, { exercise: 'Slow push-up', sets: 3, lowering: 3 },
      { exercise: 'Split squat', sets: 3 }, { exercise: 'Biceps curl', sets: 2 },
    ],
  },
  B: {
    name: 'Weights B', why: 'Your second pulling and leg session of the week, with the lowering slowed down.',
    items: [
      { exercise: 'Single-leg Romanian deadlift', sets: 3 }, { exercise: 'Shoulder press', sets: 3 },
      { exercise: 'One-arm row', sets: 3, cue: 'slow lowering', lowering: 4 },
      { exercise: 'Slow squat', sets: 2, lowering: 3 }, { exercise: 'Kettlebell triceps extension', sets: 2 },
    ],
  },
  T: {
    name: 'Strength test', why: 'One all-out clean set of each lift, to compare with week 1.',
    items: Object.keys({ 'One-arm row': 1, 'Slow push-up': 1, 'Split squat': 1, 'Biceps curl': 1, 'Single-leg Romanian deadlift': 1, 'Shoulder press': 1, 'Slow squat': 1, 'Kettlebell triceps extension': 1 })
      .map(exercise => ({ exercise, sets: 1 })),
  },
};

/** Two sets of everything for the first two weeks of the plan. */
export const targetSets = (item: RoutineItem, planDay: number | null) =>
  planDay !== null && planDay < 14 ? Math.min(2, item.sets) : item.sets;

const clean25 = (sets: LiftSet[]) => sets.length > 0 && sets.every(s => s.reps >= 25 && (s.reps_left ?? 1) >= 1);

/**
 * What to try next, in a fixed order: add reps, slow the lowering, add a pause, then heavier weight.
 * `recent` holds earlier sessions for this exercise, newest first, each a list of sets.
 */
export function advice(e: Exercise, recent: LiftSet[][], painAreas: string[]): string {
  const sore = e.areas.find(a => painAreas.includes(a));
  if (sore) return `Hold at last time's numbers this week: you logged pain in your ${sore}.`;
  const last = recent[0];
  const [lo, hi] = e.range;
  if (!last?.length) return `First session: aim for ${lo} to ${hi} clean reps and note how many you had left.`;
  if (recent.length >= 2 && clean25(recent[0]) && clean25(recent[1]))
    return '25 clean reps two sessions running. Heavier weights are worth buying now.';
  const reps = last.map(s => s.reps);
  if (!reps.every(r => r >= hi)) return `Add a rep where you can. Last time: ${reps.join(', ')}.`;
  const lower = Math.max(...last.map(s => s.lowering_s ?? 0));
  if (lower < 4) return `You reached ${hi} on every set. Next step: slow the lowering to ${Math.min(4, Math.floor(lower) + 1)} seconds.`;
  if (Math.max(...last.map(s => s.pause_s ?? 0)) < 2) return 'Next step: add a 2-second pause at the hardest point.';
  return 'Keep adding reps towards 25. Heavier weights come after 25 clean reps in two sessions running.';
}
