// Drawn graphics: pose figures, progress rings and small icons. All original artwork.
import type { Workout } from '../types';

// Figures are built from a skeleton: a head, a torso, and arms and legs with one joint each.
// Each part is drawn as a tapered, rounded shape so the figure has real body volume.
type P = [number, number];
interface Figure { h: P; t: [P, P]; a: [P, P][]; l: [P, P][]; front?: boolean; prop?: string; }
const POSES: Record<string, Figure> = {
  downdog: { h: [66, 138], t: [[76, 112], [108, 64]], a: [[[56, 142], [40, 172]]], l: [[[140, 118], [168, 172]]] },
  plank: { h: [38, 106], t: [[60, 120], [120, 142]], a: [[[56, 146], [54, 172]]], l: [[[148, 154], [176, 168]]] },
  sideplank: { h: [52, 98], t: [[72, 118], [126, 144]], a: [[[66, 146], [60, 172]], [[80, 86], [86, 54]]], l: [[[152, 158], [178, 170]]] },
  chair: { h: [106, 50], t: [[110, 80], [88, 130]], a: [[[138, 66], [164, 50]]], l: [[[130, 142], [94, 178]]] },
  cobra: { h: [58, 84], t: [[70, 110], [114, 162]], a: [[[60, 140], [58, 170]]], l: [[[150, 168], [184, 170]]] },
  warrior: { h: [100, 38], t: [[100, 68], [100, 118]], a: [[[64, 72], [28, 72]], [[136, 72], [172, 72]]], l: [[[58, 136], [56, 178]], [[134, 148], [168, 178]]], front: true },
  lunge: { h: [106, 48], t: [[106, 76], [106, 128]], a: [[[94, 48], [86, 20]], [[120, 48], [128, 20]]], l: [[[62, 134], [58, 178]], [[142, 152], [174, 174]]] },
  tree: { h: [100, 44], t: [[100, 72], [100, 114]], a: [[[70, 52], [96, 16]], [[130, 52], [104, 16]]], l: [[[100, 148], [100, 182]], [[138, 132], [106, 148]]], front: true },
  balance: { h: [28, 90], t: [[48, 106], [96, 112]], a: [[[30, 116], [10, 126]]], l: [[[96, 146], [96, 182]], [[136, 104], [174, 96]]] },
  boat: { h: [52, 76], t: [[64, 98], [104, 160]], a: [[[96, 106], [128, 112]]], l: [[[134, 124], [164, 88]]] },
  fold: { h: [142, 106], t: [[124, 124], [72, 160]], a: [[[146, 138], [168, 152]]], l: [[[122, 162], [174, 166]]] },
  child: { h: [62, 158], t: [[86, 148], [150, 142]], a: [[[56, 160], [28, 170]]], l: [[[120, 170], [168, 172]]] },
  star: { h: [100, 44], t: [[100, 70], [100, 122]], a: [[[76, 50], [52, 28]], [[124, 50], [148, 28]]], l: [[[80, 152], [60, 182]], [[120, 152], [140, 182]]], front: true, prop: 'M22 96h16M162 96h16M30 134l14-6M170 134l-14-6' },
  press: { h: [100, 48], t: [[100, 74], [100, 124]], a: [[[68, 60], [66, 26]], [[132, 60], [134, 26]]], l: [[[90, 154], [84, 182]], [[110, 154], [116, 182]]], front: true, prop: 'M44 22h44M112 22h44' },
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

const f1 = (n: number) => n.toFixed(1);
/** A limb segment: a shape that tapers from radius r1 at `a` to r2 at `b`, with rounded ends. */
function seg(a: P, b: P, r1: number, r2: number): string {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
  return `M${f1(a[0] + nx * r1)} ${f1(a[1] + ny * r1)}A${r1} ${r1} 0 0 1 ${f1(a[0] - nx * r1)} ${f1(a[1] - ny * r1)}L${f1(b[0] - nx * r2)} ${f1(b[1] - ny * r2)}A${r2} ${r2} 0 0 1 ${f1(b[0] + nx * r2)} ${f1(b[1] + ny * r2)}Z`;
}
const limb = (from: P, [joint, end]: [P, P], r: [number, number, number]) => seg(from, joint, r[0], r[1]) + seg(joint, end, r[1], r[2]);
function figure(fg: Figure): string {
  const [s, hp] = fg.t, tw: [number, number] = fg.front ? [19, 15] : [16, 14];
  const ARM: [number, number, number] = [8, 7, 6], LEG: [number, number, number] = [12, 10, 7.5];
  const far = fg.front ? '' : ' far';
  const part = (cls: string, d: string) => (d ? `<path class="${cls}" d="${d}"/>` : '');
  // Far-side limbs first, then the body, then the near side, so the figure overlaps itself correctly.
  return part(`leg${far}`, fg.l[1] ? limb(hp, fg.l[1], LEG) : '') + part(`skin${far}`, fg.a[1] ? limb(s, fg.a[1], ARM) : '')
    + part('skin', seg(fg.h, s, 6, 7)) + part('leg', limb(hp, fg.l[0], LEG)) + part('top', seg(s, hp, tw[0], tw[1]))
    + part('skin', limb(s, fg.a[0], ARM)) + `<circle class="skin" cx="${fg.h[0]}" cy="${fg.h[1]}" r="14.5"/>`;
}
export function pose(name: string, cls = 'pose') {
  const [fig, motif] = name.split(':'), fg = POSES[fig] ?? POSES.downdog;
  return `<svg class="${cls}" viewBox="0 0 200 200" aria-hidden="true"><circle class="disc" cx="100" cy="104" r="92"/>${motif ? `<g class="motif" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">${MOTIFS[motif] ?? ''}</g>` : ''}<path class="mat" d="M14 191h172"/><g class="fig">${figure(fg)}</g>${fg.prop ? `<path class="prop" fill="none" stroke-linecap="round" d="${fg.prop}"/>` : ''}</svg>`;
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
