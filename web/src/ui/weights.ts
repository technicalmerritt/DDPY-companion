// The weights log: big buttons, last session's numbers filled in, and a rest timer.
import { S, views, actions, inputs, ticks, render, toast, esc, clock } from './core';
import { icon, pose } from './gfx';
import * as R from '../repo';
import { fmt, now } from '../dates';
import { ROUTINES, EXERCISES, targetSets, advice, type RoutineItem } from '../logic/weights';
import { vibrate } from '../native';
import type { LiftSet } from '../types';

interface Draft { w: number | null; reps: number; low: number; pause: number; left: number; }
const drafts: Record<string, Draft> = {};
let restEnd = 0, buzzed = true;
const restLen = () => R.meta('rest_s', 90);

function draftFor(item: RoutineItem, today: LiftSet[], hist: LiftSet[][]): Draft {
  const key = `${S.wt!.date}|${item.exercise}`;
  if (drafts[key]) return drafts[key];
  const e = EXERCISES[item.exercise];
  const from = today.at(-1) ?? hist[0]?.[today.length] ?? hist[0]?.at(-1);
  return (drafts[key] = from
    ? { w: from.weight_kg, reps: from.reps, low: from.lowering_s ?? 2, pause: from.pause_s ?? 0, left: from.reps_left ?? 2 }
    : { w: e.bodyweight ? 0 : null, reps: e.range[0], low: item.lowering ?? 2, pause: 0, left: 2 });
}
const kg = (n: number) => (n ? `${n} kg` : 'bodyweight');
const setText = (s: LiftSet) => `${kg(s.weight_kg)} × ${s.reps}${s.lowering_s ? `, ${s.lowering_s} s down` : ''}${s.pause_s ? `, ${s.pause_s} s pause` : ''}${s.reps_left !== null ? `, ${s.reps_left}${s.reps_left >= 4 ? '+' : ''} left` : ''}`;
const stepper = (id: string, label: string, val: number | null, k: string, ex: string, step: number, unit = '') =>
  `<div class="step"><label for="${id}">${label}</label><div><button data-a="bump" data-k="${k}" data-ex="${esc(ex)}" data-v="${-step}" aria-label="Less ${label}">−</button><input id="${id}" type="number" inputmode="decimal" step="${step}" min="0" value="${val ?? ''}" data-c="draft" data-k="${k}" data-ex="${esc(ex)}" placeholder="${unit}"><button data-a="bump" data-k="${k}" data-ex="${esc(ex)}" data-v="${step}" aria-label="More ${label}">+</button></div></div>`;

views.weights = () => {
  const { date, routine } = S.wt!, r = ROUTINES[routine], n = R.planDay(date), all = R.setsOn(date, routine), pain = R.painAreas();
  const targets = r.items.map(i => targetSets(i, n));
  const counts = r.items.map(i => all.filter(s => s.exercise === i.exercise).length);
  const open = S.wt!.open ?? Math.max(0, counts.findIndex((c, i) => c < targets[i]));
  const total = targets.reduce((a, b) => a + b, 0), doneN = Math.min(total, counts.reduce((a, c, i) => a + Math.min(c, targets[i]), 0));
  return `<header class="top"><button class="ghost small" data-a="tab" data-v="today">${icon('back')} Back</button><span class="pill">${fmt(date, { weekday: 'short', day: 'numeric', month: 'short' })}</span></header>
<div class="hero weights slim"><h1>${esc(r.name)}</h1><p class="why">${esc(r.why)}${n !== null && n < 14 && routine !== 'T' ? ' Two sets of each for your first two weeks.' : ''}</p>${pose('weights')}
<div class="bar light" role="img" aria-label="${doneN} of ${total} sets done"><i style="width:${(doneN / total * 100).toFixed(0)}%"></i></div><p class="lab">${doneN} of ${total} sets done</p></div>
<div id="rest" class="rest" hidden><div class="grow"><small>Rest</small><b id="restclk">0:00</b></div>${[60, 90, 120].map(s => `<button data-a="restlen" data-v="${s}" aria-pressed="${restLen() === s}">${s}s</button>`).join('')}<button data-a="restskip">Skip</button></div>
<section>${r.items.map((item, i) => {
    const e = EXERCISES[item.exercise], mine = all.filter(s => s.exercise === item.exercise), hist = R.liftHistory(item.exercise, date);
    const head = `<button class="exhead" data-a="exopen" data-v="${i}" aria-expanded="${i === open}"><span class="grow"><b>${esc(item.exercise)}${item.cue ? `, ${esc(item.cue)}` : ''}</b><small>${targets[i]} × ${e.range[0]} to ${e.range[1]}${e.each ? ' each side' : ''}</small></span><span class="count${mine.length >= targets[i] ? ' full' : ''}">${mine.length}/${targets[i]}</span></button>`;
    if (i !== open) return `<div class="ex">${head}</div>`;
    const d = draftFor(item, mine, hist), last = hist[0];
    return `<div class="ex open">${head}<p class="advice">${esc(advice(e, hist, pain))}</p>
${last ? `<p class="dim">Last time: ${last.map(s => `${kg(s.weight_kg)} × ${s.reps}`).join(', ')}.</p>` : ''}
${mine.map((s, j) => `<p class="setline"><b>Set ${j + 1}</b> ${esc(setText(s))}${j === mine.length - 1 ? `<button class="ghost small" data-a="delset" data-v="${s.id}" aria-label="Remove set ${j + 1}">Remove</button>` : ''}</p>`).join('')}
<div class="steps">${e.bodyweight ? '' : stepper(`wt-w-${i}`, 'Weight, kg', d.w, 'w', item.exercise, 0.5, 'kg')}${stepper(`wt-r-${i}`, 'Reps', d.reps, 'reps', item.exercise, 1)}${stepper(`wt-l-${i}`, 'Lowering, s', d.low, 'low', item.exercise, 1)}${stepper(`wt-p-${i}`, 'Pause, s', d.pause, 'pause', item.exercise, 1)}</div>
<p class="lab">Reps left in the tank</p><div class="chips tight">${[0, 1, 2, 3, 4].map(x => `<button data-a="left" data-ex="${esc(item.exercise)}" data-v="${x}" aria-pressed="${d.left === x}">${x}${x === 4 ? '+' : ''}</button>`).join('')}</div>
<button class="go wide" data-a="saveset" data-v="${i}">Save set ${mine.length + 1}</button></div>`;
  }).join('')}
<button class="wide" data-a="tab" data-v="today">Finish</button></section>`;
};
const draftOf = (ex: string) => drafts[`${S.wt!.date}|${ex}`];
actions.exopen = v => { S.wt!.open = S.wt!.open === Number(v) ? -1 : Number(v); render(); };
actions.bump = (v, el) => {
  const d = draftOf(el.dataset.ex!), k = el.dataset.k as 'w' | 'reps' | 'low' | 'pause';
  d[k] = Math.max(0, Math.round(((d[k] ?? 0) + Number(v)) * 2) / 2);
  render();
};
inputs.draft = (v, el) => { const d = draftOf(el.dataset.ex!); (d as any)[el.dataset.k!] = v === '' ? null : Math.max(0, Number(v)); };
actions.left = (v, el) => { draftOf(el.dataset.ex!).left = Number(v); render(); };
actions.saveset = v => {
  const { date, routine } = S.wt!, item = ROUTINES[routine].items[Number(v)], d = draftOf(item.exercise);
  if (d.w === null || Number.isNaN(d.w)) return toast('Enter the weight first.');
  if (!d.reps) return toast('Enter the reps first.');
  R.addSet({ date, routine, exercise: item.exercise, weight_kg: d.w, reps: d.reps, lowering_s: d.low, pause_s: d.pause, reps_left: d.left });
  const n = R.planDay(date), count = R.setsOn(date, routine).filter(s => s.exercise === item.exercise).length;
  S.wt!.open = count >= targetSets(item, n) ? null : Number(v);
  restEnd = now().getTime() + restLen() * 1000; buzzed = false;
  render(); toast(`Set ${count} saved.`);
};
actions.delset = v => { R.deleteSet(Number(v)); render(); toast('Set removed.'); };
actions.restlen = v => { R.setMeta('rest_s', Number(v)); if (restEnd) restEnd = now().getTime() + Number(v) * 1000; render(); };
actions.restskip = () => { restEnd = 0; buzzed = true; render(); };
ticks.push(() => {
  const bar = document.getElementById('rest'); if (!bar) return;
  const left = (restEnd - now().getTime()) / 1000;
  bar.hidden = !restEnd;
  if (!restEnd) return;
  bar.classList.toggle('over', left <= 0);
  document.getElementById('restclk')!.textContent = left > 0 ? clock(Math.ceil(left)).replace(/^0/, '') : 'Go when ready';
  if (left <= 0 && !buzzed) { buzzed = true; vibrate(500); }
  if (left < -60) restEnd = 0;
});
