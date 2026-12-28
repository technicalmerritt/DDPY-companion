// Pieces used by more than one screen.
import type { Workout, Slot } from '../types';
import { W, slotsOn, sessionsOn, setsOn, planDay, rules, workouts } from '../repo';
import { ROUTINES, targetSets } from '../logic/weights';
import { allowed, needsCuffs } from '../logic/swaps';
import type { DayLoad } from '../logic/limits';
import { esc, sheet, inputs, $ } from './core';
import { pose, poseFor, themeOf } from './gfx';

export const levelText = (w: Workout) => (w.level ? `Level ${w.level}` : 'Level not set');
export const LOAD_NAME: Record<string, string> = { hard: 'Hard', medium: 'Medium', easy: 'Easy', 'add-on': 'Add-on' };

export interface Item {
  slot: Slot; kind: 'ddpy' | 'weights'; title: string; done: boolean;
  w?: Workout; planned?: Workout; sessionId?: number; effort?: number | null; swapped?: boolean;
  sets?: number; target?: number;
}
/** Everything planned and logged for one day. */
export function dayModel(d: string) {
  const slots = slotsOn(d), sess = sessionsOn(d), n = planDay(d);
  const items: Item[] = slots.map(s => {
    if (s.kind === 'weights') {
      const r = ROUTINES[s.routine!], sets = setsOn(d, s.routine!).length;
      return { slot: s, kind: 'weights', title: r.name, done: sets > 0, sets, target: r.items.reduce((a, i) => a + targetSets(i, n), 0) };
    }
    const w = W(s.swapped_to ?? s.catalogue_id)!, se = sess.find(x => x.slot_id === s.id);
    return { slot: s, kind: 'ddpy', title: w.title, w, planned: W(s.catalogue_id), done: !!se, sessionId: se?.id, effort: se?.effort, swapped: !!s.swapped_to };
  });
  const extra = sess.filter(x => !slots.some(s => s.id === x.slot_id));
  return { items, extra, sess };
}
export function dayLoad(d: string): DayLoad {
  const { items } = dayModel(d);
  if (!items.length) return 'none';
  const ws = items.filter(i => i.w).map(i => i.w!);
  if (ws.some(w => w.load_type === 'hard')) return 'hard';
  if (items.some(i => i.kind === 'weights')) return 'weights';
  return ws.some(w => w.load_type === 'medium') ? 'medium' : 'easy';
}

/** One workout as a tappable row. */
export const row = (w: Workout, action: string, sub = '') =>
  `<button class="row" data-a="${action}" data-v="${w.id}"><span class="tile ${themeOf(w)}">${pose(poseFor(w), 'mini')}</span><span class="grow"><b>${esc(w.title)}</b><small>${levelText(w)} · ${LOAD_NAME[w.load_type]} · ${esc(w.main_goal)}${sub}</small></span><span class="mins">${w.minutes}<small>min</small></span></button>`;

// ---- a searchable workout picker ----
let pickAction = '', pickOnly: (w: Workout) => boolean = () => true;
const pickList = (q: string) => {
  const s = q.trim().toLowerCase();
  const list = workouts().filter(w => pickOnly(w) && (!s || (w.title + ' ' + w.main_goal + ' ' + w.body_focus).toLowerCase().includes(s)));
  return list.map(w => row(w, pickAction)).join('') || '<p class="dim">No workouts match.</p>';
};
/** Opens a sheet to choose a workout. `strict` hides avoided, injured-area and switched-off workouts. */
export function picker(title: string, action: string, strict: boolean) {
  const r = rules();
  pickAction = action;
  pickOnly = strict ? w => allowed(w, r) : w => r.cuffsOn || !needsCuffs(w);
  sheet(`<h2>${esc(title)}</h2><label for="pq">Search<input id="pq" type="search" data-i="pq" placeholder="Name, goal or body area" autocomplete="off"></label><div id="plist">${pickList('')}</div>`);
}
inputs.pq = v => { $('plist').innerHTML = pickList(v); };

export const RED_FLAGS = '<p class="warn"><b>Chest pain, fainting or sudden breathlessness:</b> stop and call 999.</p>';
