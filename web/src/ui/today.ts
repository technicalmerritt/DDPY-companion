// The home screen: today's session, logging, the scorecard and the run.
import { S, views, actions, forms, ticks, render, sheet, closeSheet, toast, esc, $, clock } from './core';
import { dayModel, row, levelText, LOAD_NAME, picker, RED_FLAGS, type Item } from './shared';
import { pose, poseFor, themeOf, ring, icon } from './gfx';
import * as R from '../repo';
import { today, addDays, monday, DAYS, fmt, diff, parse, now } from '../dates';
import { swaps, underTwenty, gentle, hitsArea, AREAS } from '../logic/swaps';
import { streak, goodWeeks, GOOD_WEEK } from '../logic/streaks';
import { ROUTINES } from '../logic/weights';
import { openDdpy, copy, isNative, prefGet } from '../native';
import type { Workout } from '../types';
import { tiles, dayCard, sleepCard, sleepSaysEasy } from './daily';
import { hrChip, takeHr, dropHr, onRelayStart } from './heart';

interface Timer { slotId: number | null; wid: number | null; title: string; date: string; start: number; }
const timer = () => R.meta<Timer | null>('timer', null);
let pend: { slotId: number | null; wid: number | null; title: string; dur: number | null; date: string } | null = null;
let swapSlot = 0;


function heroItem(it: Item, multi: boolean, canLog: boolean) {
  if (it.kind === 'weights')
    return `<button class="go wide" data-a="weights" data-v="${it.slot.routine}" data-d="${it.slot.date}">${it.sets ? 'Continue' : 'Log'} ${esc(it.title)}<small>${it.sets} of ${it.target} sets done</small></button>`;
  if (it.done)
    return `<div class="saved">${icon('check', 'tick')}<div class="grow"><b>${esc(it.title)} saved</b><span>${it.effort ? `Effort ${it.effort} out of 10` : 'Done'}</span></div><div class="mini2"><button data-a="details" data-v="${it.sessionId}">Add details</button><button data-a="undo" data-v="${it.sessionId}">Undo</button></div></div>`;
  if (!canLog) return '';
  return `${multi ? `<p class="lab">${esc(it.title)}, ${it.w!.minutes} min</p>` : ''}<div class="acts"><button class="go" data-a="start" data-v="${it.slot.id}">Start</button><button class="go" data-a="done" data-v="${it.slot.id}">Done</button></div>`;
}

views.today = () => {
  const d = S.date, t = today(), { items, extra } = dayModel(d), pl = R.plan(), n = R.planDay(d), r = R.rules();
  const mon = monday(d), done = R.doneDates(), canLog = d <= t;
  const strip = `<div class="week"><button class="nudge" data-a="week" data-v="-7" aria-label="Previous week">‹</button>${DAYS.map((nm, i) => {
    const x = addDays(mon, i);
    return `<button data-a="day" data-v="${x}" aria-pressed="${x === d}" class="${done.has(x) ? 'did' : ''}${x === t ? ' now' : ''}" aria-label="${fmt(x)}${done.has(x) ? ', done' : ''}">${nm}<b>${parse(x).getDate()}</b><i></i></button>`;
  }).join('')}<button class="nudge" data-a="week" data-v="7" aria-label="Next week">›</button></div>`;

  const pending = items.filter(i => i.kind === 'ddpy' && !i.done);
  const lead = items.find(i => !i.done) ?? items[0];
  const theme = lead ? themeOf(lead.w) : 'free';
  const ddpy = items.filter(i => i.w);
  const tm = timer();
  let hero: string;
  if (!items.length) {
    const before = pl && d < pl.start_date;
    hero = `<div class="hero free"><p class="pills"><span>${fmt(d)}</span></p><h1>${before ? `Your plan starts ${fmt(pl!.start_date)}` : 'Nothing planned'}</h1><p class="why">${before ? `${diff(pl!.start_date, t) > 0 ? `${diff(pl!.start_date, t)} days to go. ` : ''}Anything you log before then still counts towards your run.` : 'Log anything you do and it counts in full.'}</p>${pose('balance')}${canLog ? '<button class="go wide" data-a="logother">Log a workout</button>' : ''}</div>`;
  } else {
    const meta = [n !== null ? `Day ${n + 1} of ${diff(pl!.end_date, pl!.start_date) + 1}` : '', R.phaseOn(d)?.name ?? '', d === t ? '' : fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })].filter(Boolean);
    const facts = ddpy.length === 1 && items.length === 1 ? [`${ddpy[0].w!.minutes} min`, LOAD_NAME[ddpy[0].w!.load_type], levelText(ddpy[0].w!)] : [];
    const why = items.map(i => i.swapped ? `Your swap: ${i.w!.why_it_helps_me}.` : i.slot.reason).filter(Boolean);
    const notes = items.map(i => i.slot.note).filter(Boolean) as string[];
    const alt = items.find(i => i.slot.alt_catalogue_id && !i.swapped && !i.done);
    const hurt = ddpy.filter(i => !i.done).flatMap(i => r.injuries.filter(a => hitsArea(i.w!, a)).map(a => `${i.title} works your ${a}, which you marked as an injury. Swap if you need to.`));
    hero = `<div class="hero ${theme}"><p class="pills">${[...meta, ...facts].map(x => `<span>${esc(x)}</span>`).join('')}</p><h1>${items.map(i => esc(i.title)).join(' <em>+</em> ')}</h1>
<p class="why">${esc(why[0] ?? '')}</p>${pose(lead.kind === 'weights' ? 'weights' : poseFor(lead.w))}
${notes.map(x => `<p class="note2">${esc(x)}${/measure/i.test(x) ? ' <button data-a="body">Add measurements</button>' : ''}</p>`).join('')}
${alt ? `<p class="note2">If you feel recovered, ${esc(R.W(alt.slot.alt_catalogue_id)!.title)} is your option today. It's under Swap.</p>` : ''}
${hurt.map(x => `<p class="note2">${esc(x)}</p>`).join('')}
${items.map(i => heroItem(i, items.length > 1, canLog)).join('')}
${pending.length ? `<div class="acts three"><button data-a="swap" data-v="${pending[0].slot.id}">Swap</button><button data-a="short" data-v="${pending[0].slot.id}">Short on time</button><button data-a="ill" data-v="${pending[0].slot.id}">Not feeling great</button></div>` : ''}
${!canLog ? `<p class="note2">Planned for ${fmt(d)}. You can swap it now and log it on the day.</p>` : ''}</div>`;
  }
  const also = extra.map(s => `<div class="saved plain">${icon('check', 'tick')}<div class="grow"><b>${esc(s.title)}</b><span>${s.effort ? `Effort ${s.effort} out of 10` : 'Logged'}</span></div><div class="mini2"><button data-a="details" data-v="${s.id}">Add details</button><button data-a="undo" data-v="${s.id}">Undo</button></div></div>`).join('');

  const pain = d === t ? R.recentPain(d) : undefined;
  const sc = R.score(d), ticksN = Object.values(sc).filter(Boolean).length;
  const first = R.meta('first_use', t), from = pl && pl.start_date < first ? pl.start_date : first;
  const run = streak(t, done, R.meta<string | null>('streak_start', null), first);
  const wk = R.weekScore(monday(t)), good = goodWeeks(m => R.weekScore(m), from, t);
  const total = pl ? diff(pl.end_date, pl.start_date) + 1 : 0;
  const planDone = pl ? [...done].filter(x => x >= pl.start_date && x <= pl.end_date).length : 0;
  const backupNudge = isNative() && done.size >= 3 && !prefGet('bk.last');

  return `${strip}
${tm ? `<div class="timerbar"><div class="grow"><small>Timer running</small><b>${esc(tm.title)}</b></div><span class="clk" data-clock="${tm.start}">00:00</span><button data-a="finish">Finished</button></div>` : ''}
${d === t ? hrChip() : ''}
${hero}
<section>
${d >= t ? dayCard(d) : ''}
${also}
${items.length && canLog ? '<button class="ghost wide" data-a="logother">Log another workout</button>' : ''}
${pain ? `<div class="card"><b>You logged pain${pain.pain_area ? ` in your ${esc(pain.pain_area)}` : ''} on ${fmt(pain.date, { weekday: 'long' })}.</b><p>A gentle session is ready if you want it. Difficulty stays where it is for that area this week.</p>${pending.length ? `<button data-a="ill" data-v="${pending[0].slot.id}">See gentle options</button>` : ''}</div>` : ''}
<h2>${d === t ? "Today's five" : 'Five for the day'} <small>${ticksN} of 5</small></h2>
${tiles(d, canLog)}
${d === t ? sleepCard() : ''}
<h2>Your run</h2>
<div class="rings">
<div class="ring flame" role="img" aria-label="${run} days in a row">${icon('flame', 'big')}<b>${run}</b><span>day${run === 1 ? '' : 's'} in a row</span></div>
${ring(wk, 35, `${wk}`, `of 35 this week`, wk >= GOOD_WEEK ? 'good' : '')}
<div class="ring stars" role="img" aria-label="${good} good weeks">${icon('star', 'big')}<b>${good}</b><span>good week${good === 1 ? '' : 's'}</span></div>
</div>
<p class="dim center">${GOOD_WEEK} out of 35 makes a good week. Easy days count in full.</p>
${pl && t >= pl.start_date ? `<div class="bar" role="img" aria-label="${planDone} of ${total} plan days done"><i style="width:${(planDone / total * 100).toFixed(1)}%"></i></div><p class="dim center">${planDone} of ${total} plan days done</p>` : ''}
${backupNudge ? '<div class="card"><b>Your training is only on this phone.</b><p>Set up backups so it is safe if the phone is lost.</p><button data-a="tab" data-v="more">Set up backups</button></div>' : ''}
</section>`;
};

ticks.push(() => document.querySelectorAll<HTMLElement>('[data-clock]').forEach(el => { el.textContent = clock((now().getTime() - Number(el.dataset.clock)) / 1000); }));

// ---- logging ----
function askEffort() {
  sheet(`<h2>How hard was it?</h2><p class="dim">${esc(pend!.title)}. One tap saves it: 1 is very easy, 10 is flat out.</p><div class="eff">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => `<button data-a="eff" data-v="${i}" class="e${i}">${i}</button>`).join('')}</div>`, { close: 'Cancel' });
}
function begin(slotId: string) {
  const sl = R.slot(Number(slotId))!, w = R.W(sl.swapped_to ?? sl.catalogue_id)!;
  return { slotId: sl.id, wid: w.id, title: w.title, date: sl.date };
}
actions.done = v => { pend = { ...begin(v), dur: null }; askEffort(); };
actions.logother = () => picker('What did you do?', 'logpick', false);
actions.logpick = v => { const w = R.W(Number(v))!; pend = { slotId: null, wid: w.id, title: w.title, dur: null, date: S.date }; askEffort(); };
actions.eff = v => {
  if (!pend) return;
  const p = pend; pend = null;
  const sid = R.logSession({ date: p.date, catalogue_id: p.wid, title: p.title, slot_id: p.slotId, duration_s: p.dur, effort: Number(v) });
  const hr = p.dur !== null ? takeHr() : null;
  if (hr) R.saveHr(sid, hr.avg, hr.max, hr.samples);
  const tm = timer();
  if (tm && tm.wid === p.wid) R.setMeta('timer', null);
  closeSheet(); render(); toast(`Saved. ${p.title} done.`);
  $('app').querySelector('.hero')?.classList.add('pop');
  const w = R.W(p.wid);
  if (w && w.basis === 'title' && !w.tags_confirmed) confirmTags(w);
};
actions.undo = v => { const s = R.session(Number(v)); R.deleteSession(Number(v)); render(); toast(`${s?.title ?? 'Session'} removed.`); };

function confirmTags(w: Workout) {
  const opt = (a: (string | number)[], c: unknown) => a.map(x => `<option${String(x) === String(c ?? '') ? ' selected' : ''}>${x}</option>`).join('');
  const goals = [...new Set(R.workouts().map(x => x.main_goal))].sort();
  sheet(`<h2>Now you've done it, are these right?</h2><p class="dim">${esc(w.title)} was tagged from its title alone. Correct anything that felt different.</p>
<form data-form="tags" class="grid"><input type="hidden" name="id" value="${w.id}"><label>Level<select name="level" id="tg1">${opt([1, 2, 3, 4, 5], w.level ?? 3)}</select></label><label>Load<select name="load_type" id="tg2">${opt(['hard', 'medium', 'easy', 'add-on'], w.load_type)}</select></label><label>Main goal<select name="main_goal" id="tg3">${opt(goals, w.main_goal)}</select></label><label>Minutes<input name="minutes" id="tg4" type="number" min="1" max="180" value="${w.minutes}"></label><label class="full">Body areas<input name="body_focus" id="tg5" value="${esc(w.body_focus)}"></label><button class="go wide full">These are right</button></form>`, { close: 'Ask me next time' });
}
forms.tags = f => {
  const err = R.saveWorkout({ ...R.W(Number(f.id))!, level: Number(f.level), load_type: f.load_type as any, main_goal: f.main_goal, minutes: Number(f.minutes), body_focus: f.body_focus.trim(), basis: 'my log', tags_confirmed: 1 }, Number(f.id));
  if (err) return toast(err);
  closeSheet(); render(); toast('Tags confirmed.');
};

actions.details = v => {
  const s = R.session(Number(v))!;
  const num = (n: string, l: string, val: number | null, max: number) => `<label>${l}<input name="${n}" id="dt-${n}" type="number" inputmode="numeric" min="0" max="${max}" value="${val ?? ''}"></label>`;
  sheet(`<h2>${esc(s.title)}</h2><form data-form="details" class="grid"><input type="hidden" name="id" value="${s.id}">
<fieldset class="full"><legend>Any pain? 0 is none, 10 is the worst</legend><div class="chips tight">${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => `<label class="chip"><input type="radio" name="pain" value="${i}"${s.pain === i ? ' checked' : ''}><span>${i}</span></label>`).join('')}</div></fieldset>
<label class="full">Where?<select name="pain_area" id="dt-area"><option value="">Nowhere in particular</option>${AREAS.map(a => `<option${s.pain_area === a ? ' selected' : ''}>${a}</option>`).join('')}</select></label>
${num('minutes', 'Minutes', s.duration_s ? Math.round(s.duration_s / 60) : null, 300)}${num('avg_hr', 'Average heart rate', s.avg_hr, 230)}${num('calories', 'Calories', s.calories, 3000)}${num('effort', 'Effort, 1 to 10', s.effort, 10)}
<label class="full">Note<textarea name="note" id="dt-note" rows="2">${esc(s.note)}</textarea></label><button class="go wide full">Save details</button></form>`);
};
forms.details = f => {
  const n = (x: string) => (x === '' || x === undefined ? null : Number(x));
  const pain = n(f.pain);
  R.updateSession(Number(f.id), { pain, pain_area: f.pain_area || null, note: f.note.trim() || null, duration_s: n(f.minutes) ? n(f.minutes)! * 60 : null, avg_hr: n(f.avg_hr) || null, calories: n(f.calories) || null, effort: n(f.effort) || null });
  render();
  if (pain !== null && pain > 3) sheet(`<h2>Thanks for saying</h2><p>Pain above 3 means difficulty stays where it is for ${f.pain_area ? `your ${esc(f.pain_area)}` : 'that area'} this week, and a gentle session will be offered tomorrow.</p><p class="dim">Mat Coach can't tell you what is causing it. If it carries on or gets worse, see a GP or physio.</p>${RED_FLAGS}`);
  else { closeSheet(); toast('Details saved.'); }
};

// ---- timer ----
actions.start = v => {
  const b = begin(v);
  dropHr();
  R.setMeta('timer', { ...b, start: now().getTime() } satisfies Timer);
  void copy(b.title);
  const opened = openDdpy();
  render(); timerSheet(opened);
};
function timerSheet(opened: boolean) {
  const tm = timer(); if (!tm) return;
  sheet(`<p class="dim center">Timer running</p><h2 class="center">${esc(tm.title)}</h2><p class="clock" data-clock="${tm.start}">00:00</p>${hrChip()}
<p class="dim center">${isNative() ? (opened ? 'The title is copied, ready to paste into the DDPY search.' : 'Could not find the DDPY app on this phone. The title is copied: open DDPY yourself.') : 'The title is copied. Open DDPY and find this workout.'}</p>
<div class="acts"><button data-a="copy" data-v="${esc(tm.title)}">Copy title</button>${isNative() ? '<button data-a="ddpy">Open DDPY</button>' : ''}</div>
<button class="go wide" data-a="finish">Finished</button><button class="ghost wide" data-a="canceltimer">Cancel timer</button>`, { close: 'Hide' });
}
actions.copy = async (v, el) => { el.textContent = (await copy(v)) ? 'Copied' : 'Could not copy'; };
actions.ddpy = (_, el) => { if (!openDdpy()) el.textContent = 'DDPY not found'; };
actions.finish = () => {
  const tm = timer(); if (!tm) return;
  pend = { slotId: tm.slotId, wid: tm.wid, title: tm.title, date: tm.date, dur: Math.round((now().getTime() - tm.start) / 1000) };
  askEffort();
};
actions.canceltimer = () => { dropHr(); R.setMeta('timer', null); closeSheet(); render(); };

// ---- swaps ----
actions.swap = v => {
  const sl = R.slot(Number(v))!; swapSlot = sl.id;
  const x = R.W(sl.catalogue_id)!, r = R.rules(), s = swaps(R.workouts(), x, r, R.planWeek(sl.date));
  const alt = R.W(sl.alt_catalogue_id);
  sheet(`<h2>Swap ${esc(x.title)}</h2>
${alt ? `<h3>If you feel recovered</h3>${row(alt, 'use')}<p class="dim">This puts two hard days back to back. Your plan allows it here on purpose.</p>` : ''}
<h3>Easier</h3>${s.easier ? row(s.easier, 'use') : '<p class="dim">No easier option exists.</p>'}
<h3>Shorter</h3>${s.shorter ? row(s.shorter, 'use') : '<p class="dim">No shorter option exists.</p>'}
<button class="wide" data-a="pickswap">Choose something else</button>${sl.swapped_to ? '<button class="wide" data-a="unswap">Back to the plan</button>' : ''}`);
};
actions.pickswap = () => picker('Swap to', 'use', true);
actions.short = v => {
  swapSlot = Number(v);
  const list = underTwenty(R.workouts(), R.rules(), R.planWeek(R.slot(swapSlot)!.date));
  sheet(`<h2>Under 20 minutes</h2><p class="dim">A short session counts in full.</p>${list.map(w => row(w, 'use')).join('') || '<p>Nothing under 20 minutes fits your rules. Add a short workout in the library.</p>'}`);
};
actions.ill = v => {
  swapSlot = Number(v);
  sheet(`<h2>Take it gently</h2><p>An easy day still keeps your run going, and resting is fine too.</p>${RED_FLAGS}${gentle(R.workouts(), R.rules()).map(w => row(w, 'use')).join('')}`);
};
actions.use = v => {
  const sl = R.slot(swapSlot)!;
  R.setSwap(swapSlot, Number(v) === sl.catalogue_id ? null : Number(v));
  closeSheet(); render(true); toast('Swapped for this day only.');
};
actions.unswap = () => { R.setSwap(swapSlot, null); closeSheet(); render(); };

actions.day = v => { S.date = v; render(); };
actions.week = v => { S.date = addDays(S.date, Number(v)); render(); };
void sleepSaysEasy;
actions.weights = (v, el) => { S.wt = { date: el.dataset.d || S.date, routine: v, open: null }; S.tab = 'weights'; render(true); };
export { ROUTINES };

// When the iPad starts listening for heart rate, offer to time today's session.
onRelayStart(() => {
  const it = dayModel(today()).items.find(i => i.kind === 'ddpy' && !i.done);
  if (it) sheet(`<h2>Starting ${esc(it.title)}?</h2><p>Your iPad has just connected for heart rate. Start the timer and Mat Coach records this session too.</p><button class="go wide" data-a="start" data-v="${it.slot.id}">Start ${esc(it.title)}</button>`, { close: 'Not yet' });
});
