// Drawn graphics: pose figures, progress rings and small icons. All original artwork.
import type { Workout } from '../types';

const POSES: Record<string, [string, number, number]> = {
  dog: ['<path d="M18 90 60 30 102 90"/>', 35, 70],
  warrior: ['<path d="M24 92 36 62 62 58 104 92M62 58V30M20 30H104"/>', 62, 15],
  tree: ['<path d="M60 94V56L82 68 62 76M60 56V32M60 34 44 20 60 5 76 20Z"/>', 60, 20],
  fold: ['<path d="M30 88H102M36 86C40 70 60 62 78 66L98 82"/>', 88, 60],
  plank: ['<path d="M26 90 30 56 106 86M30 56 50 90"/>', 19, 47],
  star: ['<path d="M38 94 60 58 82 94M60 58V32M32 8 60 32 88 8"/>', 60, 18],
  press: ['<path d="M48 94 60 58 72 94M60 58V32M60 34 40 26 38 8M60 34 80 26 82 8"/><path d="M28 8H48M72 8H92" stroke-width="13"/>', 60, 19],
};
const GOAL_POSE: Record<string, string> = {
  strength: 'dog', muscle: 'plank', legs: 'warrior', balance: 'tree', skill: 'tree', core: 'plank',
  conditioning: 'star', mobility: 'fold', recovery: 'fold',
};
export const poseFor = (w?: Workout) => (w ? GOAL_POSE[w.main_goal] ?? 'dog' : 'press');
export function pose(name: string, cls = 'pose') {
  const [d, cx, cy] = POSES[name] ?? POSES.dog;
  return `<svg class="${cls}" viewBox="0 0 120 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="9" stroke-linecap="round" stroke-linejoin="round">${d}</g><circle cx="${cx}" cy="${cy}" r="8.5" fill="currentColor"/></svg>`;
}
/** Colour theme for a workout or a weights session. */
export const themeOf = (w?: Workout) => (w ? ({ hard: 'hard', medium: 'medium', easy: 'easy', 'add-on': 'addon' } as const)[w.load_type] : 'weights');

export function ring(value: number, max: number, big: string, label: string, cls = '') {
  const r = 42, c = 2 * Math.PI * r, f = Math.max(0, Math.min(1, max ? value / max : 0));
  return `<div class="ring ${cls}" role="img" aria-label="${label}: ${big}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="${r}" class="track"/><circle cx="50" cy="50" r="${r}" class="fill" stroke-dasharray="${(c * f).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 50 50)"/></svg><b>${big}</b><span>${label}</span></div>`;
}
const I: Record<string, string> = {
  yoga: '<circle cx="12" cy="5" r="2.6" fill="currentColor" stroke="none"/><path d="M12 9v5M4 12c3 0 5-1 8-3 3 2 5 3 8 3M5 20c2-3 4-5 7-6 3 1 5 3 7 6"/>',
  protein: '<path d="M12 3c4 0 6 6 6 10a6 6 0 0 1-12 0c0-4 2-10 6-10Z"/>',
  food_logged: '<path d="M5 3v8M8 3v8M5 7h3M6.5 11v10M17 3c-2 2-3 5-3 9h3V3Zm0 9v9"/>',
  walk: '<circle cx="13" cy="4" r="2.4" fill="currentColor" stroke="none"/><path d="M13 8l-3 5 4 3 1 5M10 13l-3 8M13 9l4 3 3-1M10 10l-4 3"/>',
  bedtime: '<path d="M19 14A8 8 0 0 1 9 4a8 8 0 1 0 10 10Z"/>',
  flame: '<path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-7 1 2 2 3 3 3 0-3-1-5 0-8Z" fill="currentColor" stroke="none"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8Z" fill="currentColor" stroke="none"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill="currentColor" stroke="none"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',
  cup: '<path d="M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V8ZM16 10h2a2 2 0 0 1 0 5h-2M8 3v2M12 3v2"/>',
  shop: '<path d="M4 10v10h16V10M3 10l2-6h14l2 6a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0ZM10 20v-5h4v5"/>',
};
export const icon = (n: string, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
