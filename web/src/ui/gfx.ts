// Drawn graphics: pose figures, progress rings and small icons. All original artwork.
import type { Workout } from '../types';

// Each figure is drawn on a 200 by 200 canvas: limbs as rounded strokes, then the head.
// [limb paths, head x, head y, extra props drawn in the accent tone]
const POSES: Record<string, [string, number, number, string?]> = {
  downdog: ['M38 172 72 112 104 62 168 172', 70, 138],
  plank: ['M52 172 58 118 172 166', 40, 104],
  sideplank: ['M60 172 70 118 176 170M70 118 84 56', 52, 100],
  chair: ['M92 176 130 142 86 128 110 76 164 50', 104, 50],
  cobra: ['M182 170 112 166 66 108M70 116 58 170', 56, 86],
  warrior: ['M56 176 56 134 100 116 168 176M100 116 100 62M28 72 172 72', 100, 40],
  lunge: ['M58 176 60 134 106 126 172 174M106 126 106 68M106 72 84 26M106 72 128 26', 106, 46],
  tree: ['M100 180 100 110 136 132 104 148M100 110 100 68M100 72 68 50 100 16 132 50 100 72', 100, 46],
  balance: ['M96 180 96 112 172 96M96 112 44 106 10 124', 28, 90],
  boat: ['M164 86 104 160 62 96M70 108 126 112', 50, 74],
  fold: ['M172 166 72 160 126 122 166 150', 142, 106],
  child: ['M166 172 122 170 152 138C128 118 98 128 82 150L30 170', 62, 160],
  star: ['M60 180 100 122 140 180M100 122 100 70M52 30 100 72 148 30', 100, 46, 'M22 96h16M162 96h16M30 134l14-6M170 134l-14-6'],
  press: ['M84 180 100 124 116 180M100 124 100 70M100 74 68 58 66 24M100 74 132 58 134 24', 100, 48, 'M44 22h44M112 22h44'],
};
// A backdrop motif for each kind of training, drawn behind the figure.
const MOTIFS: Record<string, string> = {
  bolt: '<path d="M158 6 126 62h22l-14 44 44-62h-24Z" fill="currentColor" stroke="none"/>',
  flame: '<path d="M14 118h20l10-26 14 50 12-36 8 12h16"/><path d="M160 10c6 14 20 20 20 38a20 20 0 0 1-40 0c0-10 6-14 10-22 4 6 6 8 8 8 2-8-2-14 2-24Z" fill="currentColor" stroke="none"/>',
  wave: '<path d="M8 34c20-18 40 18 60 0s40 18 60 0 40 18 60 0M8 60c20-18 40 18 60 0s40 18 60 0 40 18 60 0"/>',
  moon: '<path d="M180 50a34 34 0 0 1-44-44 34 34 0 1 0 44 44Z" fill="currentColor" stroke="none"/><path d="M40 26v12M34 32h12M72 60v8M68 64h8M22 74v8M18 78h8"/>',
  orbit: '<ellipse cx="100" cy="100" rx="94" ry="34" transform="rotate(-24 100 100)"/><circle cx="182" cy="56" r="9" fill="currentColor" stroke="none"/>',
  rings: '<circle cx="100" cy="112" r="90"/><circle cx="100" cy="112" r="64"/><circle cx="100" cy="112" r="38"/>',
  peaks: '<path d="M2 150 50 74 84 118 132 36 198 150"/><path d="M116 62 132 36 148 64 132 56Z" fill="currentColor" stroke="none"/>',
  spark: '<path d="M164 8l6 18 18 6-18 6-6 18-6-18-18-6 18-6ZM30 36l4 10 10 4-10 4-4 10-4-10-10-4 10-4Z" fill="currentColor" stroke="none"/>',
  plates: '<circle cx="26" cy="96" r="20"/><circle cx="26" cy="96" r="6" fill="currentColor" stroke="none"/><circle cx="178" cy="130" r="14"/><circle cx="178" cy="130" r="4" fill="currentColor" stroke="none"/>',
};
// Which figures and backdrop suit each main goal. A workout always gets the same one, picked from its title.
const GOAL_ART: Record<string, [string[], string]> = {
  strength: [['downdog', 'plank', 'sideplank', 'chair'], 'bolt'],
  muscle: [['plank', 'chair', 'cobra', 'sideplank'], 'bolt'],
  legs: [['warrior', 'lunge', 'chair'], 'peaks'],
  balance: [['tree', 'balance', 'warrior'], 'orbit'],
  skill: [['balance', 'tree', 'sideplank'], 'spark'],
  core: [['boat', 'plank', 'sideplank'], 'rings'],
  conditioning: [['star', 'lunge', 'chair'], 'flame'],
  mobility: [['fold', 'cobra', 'downdog', 'lunge'], 'wave'],
  recovery: [['child', 'fold', 'cobra'], 'moon'],
};
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
/** The illustration for a workout, as "figure:backdrop". With no workout it is the weights figure. */
export function poseFor(w?: Workout): string {
  if (!w) return 'press:plates';
  const [figs, motif] = GOAL_ART[w.main_goal] ?? [Object.keys(POSES).slice(0, 12), 'spark'];
  return `${figs[hash(w.title) % figs.length]}:${motif}`;
}
export const POSE_NAMES = Object.keys(POSES);
export function pose(name: string, cls = 'pose') {
  const [fig, motif] = name.split(':'), [d, cx, cy, prop] = POSES[fig] ?? POSES.downdog;
  return `<svg class="${cls}" viewBox="0 0 200 200" aria-hidden="true"><circle class="disc" cx="100" cy="104" r="92"/>${motif ? `<g class="motif" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${MOTIFS[motif] ?? ''}</g>` : ''}<path class="mat" d="M14 190h172"/><g class="fig" fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${prop ? `<path class="prop" d="${prop}"/>` : ''}</g><circle class="fig" cx="${cx}" cy="${cy}" r="14" fill="currentColor"/></svg>`;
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
