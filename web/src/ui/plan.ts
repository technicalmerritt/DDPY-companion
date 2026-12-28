// The 90-day plan: a week at a time, with moves and changes.
import { S, views, actions, render, sheet, closeSheet, toast, esc } from './core';
import { dayModel, dayLoad, picker, LOAD_NAME } from './shared';
import * as R from '../repo';
import { today, addDays, DAYS, short, diff, fmt, dow } from '../dates';
import { weekWarnings } from '../logic/limits';

let editSlot = 0, moveFrom = '', moveTo = '';
const weeksIn = (p: R.Plan) => Math.ceil((diff(p.end_date, p.start_date) + 1) / 7);
const curWeek = (p: R.Plan) => Math.max(0, Math.min(weeksIn(p) - 1, Math.floor(diff(today(), p.start_date) / 7)));
const warningsFor = (mon: string) => {
  const ph = R.phaseOn(addDays(mon, 3))?.name;
  return weekWarnings([0, 1, 2, 3, 4, 5, 6].map(i => dayLoad(addDays(mon, i))), dayLoad(addDays(mon, -1)), dayLoad(addDays(mon, 7)), ph === 'Peak');
};

views.plan = () => {
  const p = R.plan();
  if (!p) return '<header class="top"><h1>Plan</h1></header><section><p>No plan yet.</p></section>';
  const n = weeksIn(p), w = S.planWeek ?? curWeek(p), mon = addDays(p.start_date, w * 7), t = today(), done = R.doneDates();
  // One column of seven dots per week: colour shows the load, a filled dot is a day done.
  const grid = `<div class="dots" style="--n:${n}">${Array.from({ length: n }, (_, i) => `<button data-a="pweek" data-v="${i}" aria-pressed="${i === w}" aria-label="Week ${i + 1}"><small>${i + 1}</small>${[0, 1, 2, 3, 4, 5, 6].map(j => {
    const d = addDays(p.start_date, i * 7 + j);
    return d > p.end_date ? '<i class="none"></i>' : `<i class="${dayLoad(d)}${done.has(d) ? ' did' : ''}${d === t ? ' now' : ''}"></i>`;
  }).join('')}</button>`).join('')}</div>`;
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)).filter(d => d <= p.end_date);
  const warn = warningsFor(mon);
  const counts = days.map(dayLoad).reduce((a, l) => ({ ...a, [l]: (a[l] ?? 0) + 1 }), {} as Record<string, number>);
  const summary = (['hard', 'weights', 'medium', 'easy'] as const).filter(k => counts[k]).map(k => `${counts[k]} ${k}`).join(', ');
  return `<header class="top"><h1>Plan</h1><span class="pill">${esc(R.phaseOn(days[0])?.name ?? '')} · week ${w + 1} of ${n}</span></header>
<section>${grid}<p class="legend"><i class="hard"></i>Hard <i class="medium"></i>Medium <i class="easy"></i>Easy <i class="weights"></i>Weights</p>
<p class="sum">${summary}.</p>${warn.map(x => `<p class="warn">${esc(x)}</p>`).join('')}
${days.map(d => {
    const { items } = dayModel(d), load = dayLoad(d), mins = items.reduce((a, i) => a + (i.w?.minutes ?? 0), 0), all = items.length > 0 && items.every(i => i.done);
    return `<button class="dayrow ${load}${d === t ? ' now' : ''}" data-a="pday" data-v="${d}"><span class="when"><b>${DAYS[dow(d)]}</b><small>${short(d)}</small></span><span class="grow"><b>${items.map(i => esc(i.title)).join(' + ')}</b><small>${load === 'weights' ? 'Weights' : LOAD_NAME[load] ?? ''}${mins ? ` · ${mins} min${items.some(i => i.kind === 'weights') ? ' + weights' : ''}` : ''}${items.some(i => i.swapped) ? ' · swapped' : ''}${all ? ' · done' : ''}</small></span></button>`;
  }).join('')}</section>`;
};
actions.pweek = v => { S.planWeek = Number(v); render(); };
actions.pday = v => {
  const { items } = dayModel(v), locked = items.some(i => i.done);
  moveFrom = v;
  sheet(`<h2>${fmt(v)}</h2>${items.map(i => `<div class="card"><b>${esc(i.title)}</b><p>${esc(i.swapped ? `Swapped from ${i.planned!.title}.` : i.slot.reason)}</p>${i.slot.note ? `<p class="dim">${esc(i.slot.note)}</p>` : ''}${i.kind === 'ddpy' && !i.done ? `<button data-a="pchange" data-v="${i.slot.id}">Change workout</button>` : ''}</div>`).join('')}
<button class="go wide" data-a="pgo" data-v="${v}">Open this day</button>
${locked ? '<p class="dim">This day has something logged, so it stays where it is.</p>' : '<button class="wide" data-a="pmove">Move to another day this week</button>'}`);
};
actions.pgo = v => { S.date = v; S.tab = 'today'; closeSheet(); render(true); };
actions.pchange = v => { editSlot = Number(v); picker('Change to', 'pset', true); };
actions.pset = v => {
  const w = R.W(Number(v))!;
  R.setSlotWorkout(editSlot, w.id, w.why_it_helps_me ? w.why_it_helps_me + '.' : 'Your choice for this day.');
  closeSheet(); render(); toast('Plan changed.');
};
actions.pmove = () => {
  const p = R.plan()!, mon = addDays(moveFrom, -dow(moveFrom));
  const days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)).filter(d => d !== moveFrom && d >= p.start_date && d <= p.end_date);
  sheet(`<h2>Swap ${fmt(moveFrom, { weekday: 'long' })} with</h2>${days.map(d => {
    const m = dayModel(d), locked = m.items.some(i => i.done);
    return `<button class="row" data-a="pmoveto" data-v="${d}"${locked ? ' disabled' : ''}><span class="grow"><b>${fmt(d, { weekday: 'long' })}</b><small>${m.items.map(i => esc(i.title)).join(' + ')}${locked ? ' · already logged' : ''}</small></span></button>`;
  }).join('')}`, { close: 'Cancel' });
};
actions.pmoveto = v => {
  moveTo = v;
  const mon = addDays(moveFrom, -dow(moveFrom)), before = warningsFor(mon);
  R.swapDays(moveFrom, moveTo);
  const added = warningsFor(mon).filter(x => !before.includes(x));
  if (!added.length) { closeSheet(); render(); toast('Days swapped.'); return; }
  R.swapDays(moveFrom, moveTo); // put it back until the user decides
  sheet(`<h2>This breaks one of your limits</h2>${added.map(x => `<p class="warn">${esc(x)}</p>`).join('')}<p>It's your plan, so you can still do it.</p><button class="go wide" data-a="pforce">Move anyway</button>`, { close: 'Leave it as it is' });
};
actions.pforce = () => { R.swapDays(moveFrom, moveTo); closeSheet(); render(); toast('Days swapped.'); };
