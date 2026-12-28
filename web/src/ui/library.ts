// The workout library: search, filters, workout pages, adding and editing.
import { S, views, actions, inputs, forms, render, sheet, closeSheet, toast, esc, $ } from './core';
import { row, levelText, LOAD_NAME } from './shared';
import { pose, poseFor, themeOf, icon } from './gfx';
import * as R from '../repo';
import { today, addDays, short } from '../dates';
import { alternatives, needsCuffs } from '../logic/swaps';
import type { Workout } from '../types';

const split = (s: string) => s.split(';').map(x => x.trim()).filter(Boolean);
const FILTERS: [string, string, (w: Workout) => string[]][] = [
  ['goal', 'Goal', w => [w.main_goal]], ['area', 'Body area', w => split(w.body_focus)],
  ['load', 'Load', w => [w.load_type]], ['kit', 'Kit', w => split(w.equipment)],
];
function matches() {
  const f = S.f, q = S.q.trim().toLowerCase(), st = R.stats(), cut = addDays(today(), -30);
  return R.workouts().filter(w =>
    (!q || [w.title, w.main_goal, w.also_helps, w.body_focus].join(' ').toLowerCase().includes(q)) &&
    FILTERS.every(([k, , get]) => !f[k] || get(w).includes(f[k])) &&
    (!f.min || w.minutes <= Number(f.min)) && (!f.lev || String(w.level) === f.lev) &&
    (!f.never || !st.has(w.id)) && (!f.old || !st.has(w.id) || st.get(w.id)!.last! < cut) && (!f.fav || w.favourite));
}
function list() {
  const hits = matches(), st = R.stats(), r = R.rules();
  return `<p class="dim" aria-live="polite">${hits.length} of ${R.workouts().length} workouts</p>` + (hits.map(w => {
    const s = st.get(w.id);
    const tags = [w.favourite ? 'favourite' : '', w.avoid ? 'avoided' : '', needsCuffs(w) && !r.cuffsOn ? 'switched off' : '', s ? `done ${s.times}×` : ''].filter(Boolean);
    return row(w, 'open', tags.length ? ` · ${tags.join(' · ')}` : '');
  }).join('') || '<p>No workouts match. Clear a filter to see more.</p>');
}
views.library = () => {
  const f = S.f, o = (v: string | number, cur: unknown, text = String(v)) => `<option value="${esc(v)}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${esc(text)}</option>`;
  const chip = (k: string, t: string) => `<button data-a="ftoggle" data-v="${k}" aria-pressed="${!!f[k]}">${t}</button>`;
  return `<header class="top"><h1>Library</h1><button class="go small" data-a="edit" data-v="">Add workout</button></header><section>
<label for="q">Search<input id="q" type="search" data-i="q" value="${esc(S.q)}" placeholder="Name, goal or body area" autocomplete="off"></label>
<div class="grid">${FILTERS.map(([k, n, get]) => `<label>${n}<select id="f-${k}" data-c="filter" data-k="${k}">${o('', f[k], 'Any')}${[...new Set(R.workouts().flatMap(get))].sort().map(v => o(v, f[k])).join('')}</select></label>`).join('')}
<label>Time<select id="f-min" data-c="filter" data-k="min">${o('', f.min, 'Any')}${[20, 30, 45, 60].map(v => o(v, f.min, `Up to ${v} min`)).join('')}</select></label>
<label>Level<select id="f-lev" data-c="filter" data-k="lev">${o('', f.lev, 'Any')}${[1, 2, 3, 4, 5].map(v => o(v, f.lev)).join('')}</select></label></div>
<div class="chips">${chip('never', 'Never done')}${chip('old', 'Not done in 30 days')}${chip('fav', 'Favourites')}<button data-a="fclear">Clear</button></div>
<div id="list">${list()}</div></section>`;
};
inputs.q = v => { S.q = v; $('list').innerHTML = list(); };
inputs.filter = (v, el) => { S.f[el.dataset.k!] = v; $('list').innerHTML = list(); };
actions.ftoggle = v => { S.f[v] = !S.f[v]; render(); };
actions.fclear = () => { S.f = {}; S.q = ''; render(); };

const BASIS: Record<string, string> = { described: "Based on DDPY's description", title: 'Guessed from the title. You will be asked to confirm after you first do it', 'my log': 'From your own experience' };
actions.open = v => {
  const w = R.W(Number(v))!, r = R.rules(), a = alternatives(R.workouts(), w, r), s = R.stats().get(w.id), notes = R.notesFor(w.id);
  const alt = (n: string, y?: Workout) => y ? row(y, 'open', ` · ${n}`) : `<p class="dim">${n}: none with this goal.</p>`;
  const flag = (k: string, n: string, on: number) => `<button data-a="flag" data-v="${k}" data-id="${w.id}" aria-pressed="${!!on}">${n}</button>`;
  sheet(`<div class="banner ${themeOf(w)}">${pose(poseFor(w))}<p class="pills"><span>${w.minutes} min</span><span>${LOAD_NAME[w.load_type]}</span><span>${levelText(w)}</span></p><h2>${esc(w.title)}</h2></div>
${needsCuffs(w) && !r.cuffsOn ? '<p class="warn">Switched off. Blood flow restriction is not right for everyone: check with a doctor first, then turn cuff workouts on under More.</p>' : ''}
<h3>Why this helps me</h3><p>${esc(w.why_it_helps_me) || 'Not written yet.'}${w.why_it_helps_me ? '.' : ''}</p>
<dl><dt>Main goal</dt><dd>${esc(w.main_goal)}</dd><dt>Also helps</dt><dd>${esc(w.also_helps) || 'Not set'}</dd><dt>Body areas</dt><dd>${esc(w.body_focus)}</dd><dt>Kit</dt><dd>${esc(w.equipment)}</dd><dt>How sure</dt><dd>${BASIS[w.basis] ?? esc(w.basis)}</dd></dl>
<h3>My history</h3>${s ? `<dl><dt>Times done</dt><dd>${s.times}</dd><dt>Last done</dt><dd>${short(s.last!)}</dd><dt>Average heart rate</dt><dd>${s.avg_hr ? Math.round(s.avg_hr) + ' bpm' : 'Not recorded'}</dd><dt>Calories a minute</dt><dd>${s.kcal_min ? s.kcal_min.toFixed(1) : 'Not recorded'}</dd><dt>Average effort</dt><dd>${s.effort ? s.effort.toFixed(1) + ' out of 10' : 'Not recorded'}</dd></dl>` : '<p class="dim">Not done yet.</p>'}
${notes.map(n => `<p class="quote"><small>${short(n.date)}</small> ${esc(n.note)}</p>`).join('')}
<h3>My rating</h3><div class="stars5">${[1, 2, 3, 4, 5].map(i => `<button data-a="rate" data-v="${i}" data-id="${w.id}" aria-label="${i} star${i > 1 ? 's' : ''}" aria-pressed="${(w.my_rating ?? 0) >= i}">${icon('star')}</button>`).join('')}</div>
<h3>Better choices like this</h3>${alt('Easier', a.easier)}${alt('Harder', a.harder)}${alt('Shorter', a.shorter)}
<div class="chips">${flag('favourite', 'Favourite', w.favourite)}${flag('dislike', 'Dislike', w.dislike)}${flag('avoid', 'Avoid', w.avoid)}<button data-a="edit" data-v="${w.id}">Edit</button></div>`);
};
actions.flag = (k, el) => { const w = R.W(Number(el.dataset.id))!; R.setFlag(w.id, k as any, (w as any)[k] ? 0 : 1); render(); actions.open(String(w.id), el); };
actions.rate = (v, el) => { const w = R.W(Number(el.dataset.id))!; R.setFlag(w.id, 'my_rating', w.my_rating === Number(v) ? null : Number(v)); actions.open(String(w.id), el); };

actions.edit = v => {
  const w: Partial<Workout> = R.W(Number(v)) ?? { title: '', minutes: 30, level: 3, load_type: 'medium', main_goal: 'strength', also_helps: '', body_focus: 'full body', why_it_helps_me: '', equipment: 'mat' };
  const o = (a: (string | number)[], c: unknown) => a.map(x => `<option${String(x) === String(c ?? '') ? ' selected' : ''}>${x}</option>`).join('');
  const goals = [...new Set([...R.workouts().map(x => x.main_goal), 'strength'])].sort();
  sheet(`<h2>${v ? 'Edit workout' : 'Add a workout'}</h2><form data-form="workout" class="grid"><input type="hidden" name="id" value="${esc(v)}">
<label class="full">Title<input id="w-title" name="title" required value="${esc(w.title)}" autocomplete="off"></label>
<label>Minutes<input id="w-min" name="minutes" type="number" inputmode="numeric" min="1" max="180" required value="${w.minutes}"></label>
<label>Level<select id="w-lev" name="level"><option value="">Not set</option>${o([1, 2, 3, 4, 5], w.level)}</select></label>
<label>Load<select id="w-load" name="load_type">${o(['hard', 'medium', 'easy', 'add-on'], w.load_type)}</select></label>
<label>Main goal<select id="w-goal" name="main_goal">${o(goals, w.main_goal)}</select></label>
<label class="full">Body areas, separated by ;<input id="w-body" name="body_focus" value="${esc(w.body_focus)}"></label>
<label class="full">Also helps<input id="w-also" name="also_helps" value="${esc(w.also_helps)}"></label>
<label class="full">Kit<input id="w-kit" name="equipment" value="${esc(w.equipment)}"></label>
<label class="full">Why this helps me, in your own words<textarea id="w-why" name="why_it_helps_me" rows="2">${esc(w.why_it_helps_me)}</textarea></label>
<p id="w-err" class="warn full" role="alert" hidden></p><button class="go wide full">Save workout</button></form>`, { close: 'Cancel' });
};
forms.workout = f => {
  const id = f.id ? Number(f.id) : undefined;
  const err = R.saveWorkout({
    title: f.title, minutes: Number(f.minutes), level: f.level ? Number(f.level) : null, load_type: f.load_type as any, main_goal: f.main_goal,
    body_focus: f.body_focus.trim(), also_helps: f.also_helps.trim(), equipment: f.equipment.trim() || 'mat',
    why_it_helps_me: f.why_it_helps_me.trim().replace(/\.+$/, ''), ...(id ? {} : { basis: 'my log' as const, tags_confirmed: 1 }),
  }, id);
  if (err) { const e = $('w-err'); e.textContent = err; e.hidden = false; return; }
  closeSheet(); render(); toast('Workout saved.');
};
