// The daily tools behind "Today's five": protein, food, walking, the sleep coach and the timed day plan.
import { S, views, actions, forms, ticks, render, sheet, closeSheet, toast, esc, clock } from './core';
import { icon, ring } from './gfx';
import { dayModel } from './shared';
import * as R from '../repo';
import * as N from '../native';
import { today, addDays, fmt, short, now, dow, iso } from '../dates';
import { tonight, summary, advice, dur, hm, toMin, type Night } from '../logic/sleep';
import { dayPlan, type DayPrefs, type Kind } from '../logic/dayplan';

const pad = (n: number) => String(n).padStart(2, '0');
const stamp = (d: Date) => `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const clockOf = (isoTime: string) => isoTime.slice(11, 16);
const nowMin = () => now().getHours() * 60 + now().getMinutes();
const WEIGHTS_MIN = 25;
void views;

/** Planned training for a day: total minutes and a name. */
function training(d: string) {
  const { items } = dayModel(d);
  const minutes = items.reduce((a, i) => a + (i.w ? i.w.minutes : WEIGHTS_MIN), 0);
  return { minutes, title: items.map(i => i.title).join(' + '), hard: items.some(i => i.w?.load_type === 'hard'), items };
}

// ---- the five tiles ----
export function tiles(d: string, canLog: boolean) {
  const sc = R.score(d), p = R.dayPrefs(), pt = R.proteinTotal(d), target = R.proteinTarget(), wm = R.walkMinutes(d), h = R.healthDay(d);
  const bed = R.night(addDays(d, 1))?.bed;
  const sub: Record<R.ScoreKey, string> = {
    yoga: sc.yoga ? 'Done' : 'Log a session',
    protein: `${pt.g} of ${target} g`,
    food_logged: h?.kcal ? `${Math.round(h.kcal).toLocaleString('en-GB')} kcal logged` : sc.food_logged ? 'Logged' : 'Not yet',
    walk: wm ? `${wm} of ${R.WALK_GOAL} min` : sc.walk ? 'Done' : walkTimer() ? 'Walking…' : 'Start the timer',
    bedtime: bed ? `In bed ${clockOf(bed)}` : p ? `Lights out ${tonight(p).lights}` : 'Set up sleep coach',
  };
  const frac: Record<R.ScoreKey, number> = { yoga: +sc.yoga, protein: Math.min(1, pt.g / target), food_logged: +sc.food_logged, walk: sc.walk ? 1 : Math.min(1, wm / R.WALK_GOAL), bedtime: +sc.bedtime };
  const name: Record<R.ScoreKey, string> = { yoga: 'Training', protein: 'Protein', food_logged: 'Food logged', walk: '20-minute walk', bedtime: 'Bedtime' };
  return `<div class="score">${R.SCORE_KEYS.map(k => `<button data-a="sc" data-v="${k}" aria-pressed="${sc[k]}"${!canLog ? ' disabled' : ''}>${icon(k)}<span class="grow"><b>${name[k]}</b><small>${esc(sub[k])}</small><i class="meter"><i style="width:${(frac[k] * 100).toFixed(0)}%"></i></i></span>${sc[k] ? icon('check', 'ic done') : '<span class="chev">›</span>'}</button>`).join('')}</div>`;
}
const tickRow = (k: R.ScoreKey, label: string) => `<button class="ghost wide" data-a="sctick" data-v="${k}">${R.manualTick(S.date, k) ? 'Untick it' : label}</button>`;
actions.sctick = v => { R.toggleScore(S.date, v as R.ScoreKey); closeSheet(); render(); };
actions.sc = v => ({ yoga: yogaSheet, protein: proteinSheet, food_logged: foodSheet, walk: walkSheet, bedtime: sleepSheet } as Record<string, () => void>)[v]();

function yogaSheet() {
  const s = R.sessionsOn(S.date);
  sheet(`<h2>Training</h2><p>${s.length ? `Logged: ${esc(s.map(x => x.title).join(', '))}.` : 'This ticks itself when you log a workout. Any session counts, including an easy one.'}</p>${s.length ? '' : tickRow('yoga', 'I trained but did not log it')}`);
}

// ---- protein ----
function proteinSheet() {
  const d = S.date, pt = R.proteinTotal(d), target = R.proteinTarget(), left = Math.max(0, target - pt.g), list = R.proteinEntries(d);
  const p = R.dayPrefs(), meal = Math.round(target * 0.28 / 5) * 5;
  sheet(`<h2>Protein</h2><div class="bigring">${ring(pt.g, target, `${pt.g}`, `of ${target} g`, pt.g >= target ? 'good' : '')}</div>
<p class="center">${pt.g >= target ? 'Target reached.' : `<b>${left} g to go.</b> ${p ? `That is roughly ${Math.ceil(left / meal)} more meal${Math.ceil(left / meal) === 1 ? '' : 's'} of ${meal} g.` : ''}`}</p>
${pt.imported ? '<p class="dim center">This total comes from your food diary through Health Connect, so there is nothing to add by hand.</p>' : `
<div class="chips center">${[10, 20, 30, 40, 50].map(g => `<button data-a="padd" data-v="${g}">+${g} g</button>`).join('')}</div>
<form data-form="pcustom" class="inline"><input name="g" id="p-g" type="number" inputmode="numeric" min="1" max="200" placeholder="Other amount" aria-label="Other amount in grams"><button>Add</button></form>
${list.length ? `<h3>Added today</h3>${list.map(e => `<p class="setline"><b>${e.grams} g</b><button class="ghost small" data-a="pdel" data-v="${e.id}">Remove</button></p>`).join('')}` : ''}
<details><summary>What does 30 g look like?</summary><p class="dim">Roughly: a chicken breast, a tin of tuna, a protein shake with milk, five eggs, or a large pot of Greek yoghurt.</p></details>`}
${pt.g >= target ? '' : tickRow('protein', 'I hit my protein without counting')}
<form data-form="ptarget" class="inline"><label for="p-t">Daily target, g</label><input name="t" id="p-t" type="number" inputmode="numeric" min="40" max="350" value="${target}"><button>Save</button></form>`);
}
actions.padd = v => { R.addProtein(S.date, Number(v)); render(); proteinSheet(); };
actions.pdel = v => { R.deleteProtein(Number(v)); render(); proteinSheet(); };
forms.pcustom = f => { const g = Math.round(Number(f.g)); if (g > 0 && g <= 200) { R.addProtein(S.date, g); render(); proteinSheet(); } };
forms.ptarget = f => { const t = Math.round(Number(f.t)); if (t >= 40 && t <= 350) { R.setMeta('protein_target', t); render(); proteinSheet(); toast('Target saved.'); } };

// ---- food ----
function foodSheet() {
  const h = R.healthDay(S.date);
  sheet(`<h2>Food logged</h2>${h?.kcal ? `<p><b>${Math.round(h.kcal).toLocaleString('en-GB')} kcal</b>${h.protein_g ? ` and ${Math.round(h.protein_g)} g of protein` : ''} in your food diary for ${S.date === today() ? 'today' : short(S.date)}, read through Health Connect.</p>`
    : '<p>Log what you eat in Cronometer. If Cronometer shares with Health Connect, this ticks itself and your protein total fills in too.</p>'}
<p class="dim">Mat Coach never raises your food targets because of calories burned, and never asks you to eat less to make up for a missed session.</p>
${N.isNative() ? '<div class="acts"><button data-a="openapp" data-v="cronometer">Open Cronometer</button><button data-a="sync">Sync now</button></div>' : ''}${h?.kcal ? '' : tickRow('food_logged', 'I have logged my food')}`);
}
actions.openapp = (v, el) => { if (!N.openApp(v)) el.textContent = 'App not found'; };

// ---- walk ----
const walkTimer = () => R.meta<{ date: string; start: number } | null>('walk_timer', null);
function walkSheet() {
  const d = S.date, wm = R.walkMinutes(d), wt = walkTimer(), h = R.healthDay(d);
  sheet(`<h2>20-minute walk</h2><div class="bigring">${ring(wm, R.WALK_GOAL, `${wm}`, `of ${R.WALK_GOAL} min`, wm >= R.WALK_GOAL ? 'good' : '')}</div>
${h?.steps ? `<p class="center dim">Your watch has counted ${h.steps.toLocaleString('en-GB')} steps ${d === today() ? 'so far today' : 'that day'}.</p>` : ''}
${wt ? `<p class="clock" data-clock="${wt.start}">00:00</p><button class="go wide" data-a="walkstop">Finish walk</button><button class="ghost wide" data-a="walkcancel">Cancel</button>`
    : `${d === today() ? '<button class="go wide" data-a="walkstart">Start walking</button>' : ''}<div class="chips center">${[10, 20, 30].map(m => `<button data-a="walkadd" data-v="${m}">+${m} min</button>`).join('')}</div>`}
<p class="dim">An easy walk after a meal is ideal. It does not need to be fast, and two short walks count the same as one long one.</p>
${wm ? '<button class="ghost wide" data-a="walkclear">Clear this day\'s walks</button>' : tickRow('walk', 'I walked but did not time it')}`);
}
actions.walkstart = () => { R.setMeta('walk_timer', { date: today(), start: now().getTime() }); render(); walkSheet(); };
actions.walkstop = () => {
  const wt = walkTimer(); if (!wt) return;
  const m = Math.round((now().getTime() - wt.start) / 60000);
  R.setMeta('walk_timer', null);
  if (m >= 1) R.addWalk(wt.date, Math.min(m, 180));
  render(); walkSheet(); toast(m >= 1 ? `${m} minute walk saved.` : 'Too short to count.');
};
actions.walkcancel = () => { R.setMeta('walk_timer', null); render(); walkSheet(); };
actions.walkadd = v => { R.addWalk(S.date, Number(v)); render(); walkSheet(); };
actions.walkclear = () => { R.clearWalks(S.date); render(); walkSheet(); };
let buzzed = 0;
ticks.push(() => {
  const wt = walkTimer();
  if (wt && buzzed !== wt.start && now().getTime() - wt.start >= R.WALK_GOAL * 60000) { buzzed = wt.start; N.vibrate(600); toast('20 minutes walked. Finish when you like.'); }
});

// ---- my day: setup ----
const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
actions.daysetup = () => {
  const p: DayPrefs = R.dayPrefs() ?? { wake: '06:30', hours: 8, wind: 45, workStart: '09:00', workEnd: '17:00', travel: 15, train: 'after', workDays: [0, 1, 2, 3, 4] };
  const time = (n: string, l: string, v: string) => `<label>${l}<input name="${n}" id="ds-${n}" type="time" value="${v}" required></label>`;
  sheet(`<h2>Your day</h2><p class="dim">Mat Coach uses these to time your meals, training and bedtime. Change them whenever your routine changes.</p>
<form data-form="daysetup" class="grid">${time('wake', 'I get up at', p.wake)}<label>Sleep I want<select name="hours" id="ds-hours">${[7, 7.5, 8, 8.5, 9].map(h => `<option value="${h}"${h === p.hours ? ' selected' : ''}>${h} hours</option>`).join('')}</select></label>
${time('workStart', 'Work starts', p.workStart)}${time('workEnd', 'Work ends', p.workEnd)}
<label>Travel each way, minutes<input name="travel" id="ds-travel" type="number" inputmode="numeric" min="0" max="180" value="${p.travel}" required></label>
<label>Wind-down, minutes<select name="wind" id="ds-wind">${[30, 45, 60, 90].map(m => `<option${m === p.wind ? ' selected' : ''}>${m}</option>`).join('')}</select></label>
<fieldset class="full"><legend>Days I work</legend><div class="chips tight">${DAY_NAMES.map((n, i) => `<label class="chip"><input type="checkbox" name="wd${i}"${p.workDays.includes(i) ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div></fieldset>
<fieldset class="full"><legend>On work days I train</legend><div class="chips tight"><label class="chip"><input type="radio" name="train" value="before"${p.train === 'before' ? ' checked' : ''}><span>Before work</span></label><label class="chip"><input type="radio" name="train" value="after"${p.train === 'after' ? ' checked' : ''}><span>After work</span></label></div></fieldset>
<button class="go wide full">Save my day</button></form>`, { close: 'Cancel' });
};
forms.daysetup = f => {
  const p: DayPrefs = { wake: f.wake, hours: Number(f.hours), wind: Number(f.wind), workStart: f.workStart, workEnd: f.workEnd, travel: Number(f.travel) || 0, train: f.train === 'before' ? 'before' : 'after', workDays: DAY_NAMES.map((_, i) => i).filter(i => f[`wd${i}`]) };
  if (toMin(p.workEnd) <= toMin(p.workStart)) return toast('Work has to end after it starts.');
  R.setMeta('day_prefs', p); closeSheet(); render(); toast('Saved. Your day is planned.');
};

// ---- my day: the timeline ----
const KIND_ICON: Record<Kind, string> = { wake: 'sun', food: 'food_logged', snack: 'protein', work: 'shop', train: 'yoga', walk: 'walk', caffeine: 'cup', wind: 'bedtime', sleep: 'bedtime' };
function planFor(d: string) {
  const p = R.dayPrefs(); if (!p) return null;
  const tr = training(d);
  return { p, tr, plan: dayPlan(p, dow(d), tr.minutes, tr.title || 'Training', R.proteinTarget()) };
}
/** The card on the Today screen: what is next, and the full day one tap away. */
export function dayCard(d: string) {
  const x = planFor(d);
  if (!x) return `<div class="card nextup"><b>Plan your day around the shop</b><p>Tell Mat Coach when you get up and when you work, and it will time your meals, pre-workout snack, training and bedtime.</p><button class="go" data-a="daysetup">Set up my day</button></div>`;
  const isToday = d === today(), nm = nowMin();
  const next = isToday ? x.plan.steps.find(s => s.at >= nm - 10 && s.kind !== 'work') : x.plan.steps[0];
  const after = next ? x.plan.steps.find(s => s.at > next.at && s.kind !== 'work') : undefined;
  return `<button class="card nextup" data-a="dayplan">${next ? `<small>${isToday ? (next.at <= nm ? 'Now' : `Next, at ${hm(next.at)}`) : `Starts ${hm(next.at)}`}</small><b>${esc(next.title)}</b><p>${esc(next.text)}</p>${after ? `<p class="dim">Then ${esc(after.title.toLowerCase() === after.title ? after.title : after.title)} at ${hm(after.at)}.</p>` : ''}` : '<small>Today</small><b>Day done</b><p>Everything on the plan is behind you. Sleep well.</p>'}<span class="more">See the whole day ›</span></button>`;
}
actions.dayplan = () => {
  const d = S.date, x = planFor(d); if (!x) return actions.daysetup('', document.body);
  const nm = d === today() ? nowMin() : -1;
  const steps = x.plan.steps, cur = nm < 0 ? -1 : steps.reduce((a, s, i) => (s.at <= nm ? i : a), -1);
  sheet(`<h2>${d === today() ? 'Today' : fmt(d, { weekday: 'long', day: 'numeric', month: 'short' })}, hour by hour</h2>
${x.plan.warnings.map(w => `<p class="warn">${esc(w)}</p>`).join('')}
<ol class="tl">${steps.map((s, i) => `<li class="k-${s.kind}${i === cur ? ' cur' : ''}${nm >= 0 && i < cur ? ' past' : ''}"><time>${hm(s.at)}</time><span class="dot">${icon(KIND_ICON[s.kind])}</span><div><b>${esc(s.title)}</b>${s.end ? `<small> until ${hm(s.end)}</small>` : ''}<p>${esc(s.text)}</p></div></li>`).join('')}</ol>
<p class="dim">Times are a guide, built from your routine and today's session. Meal sizes split your ${R.proteinTarget()} g of protein across the day. This is general guidance, not medical or dietetic advice.</p>
<button class="wide" data-a="daysetup">Change my routine</button>`);
};

// ---- sleep coach ----
function bars(list: Night[], to: string, goal: number) {
  const days = [6, 5, 4, 3, 2, 1, 0].map(i => addDays(to, -i)), max = Math.max(goal + 100, ...list.map(n => n.minutes ?? 0));
  const H = 90, y = (m: number) => H - (m / max) * H;
  return `<svg class="bars" viewBox="0 0 280 ${H + 22}" role="img" aria-label="Sleep over the last seven nights">${days.map((d, i) => {
    const n = list.find(x => x.date === d), m = n?.minutes ?? 0;
    return `${m ? `<rect x="${i * 40 + 6}" y="${y(m).toFixed(1)}" width="28" height="${(H - y(m)).toFixed(1)}" rx="6" class="${m >= goal - 30 ? 'ok' : m >= goal - 120 ? 'mid' : 'low'}"/><text x="${i * 40 + 20}" y="${(y(m) - 4).toFixed(1)}" class="v">${(m / 60).toFixed(1)}</text>` : `<rect x="${i * 40 + 6}" y="${H - 3}" width="28" height="3" rx="1.5" class="none"/>`}<text x="${i * 40 + 20}" y="${H + 16}">${DAY_NAMES[dow(d)][0]}</text>`;
  }).join('')}<line x1="0" x2="280" y1="${y(goal).toFixed(1)}" y2="${y(goal).toFixed(1)}"/></svg>`;
}
function sleepState(t = today()) {
  const p = R.dayPrefs(); if (!p) return null;
  const list = R.nights(t), s = summary(list, t, p), tr = training(t);
  return { p, list, s, tn: tonight(p), adv: advice(s, p, tr.hard && tr.items.some(i => i.w && !i.done)) };
}
/** The sleep card on the Today screen. */
export function sleepCard() {
  const x = sleepState(); if (!x) return '';
  return `<button class="card sleepcard ${x.adv.tone}" data-a="sc" data-v="bedtime">${icon('bedtime')}<span class="grow"><small>Sleep coach</small><b>${esc(x.adv.title)}</b><p>${esc(x.adv.text)}</p></span></button>`;
}
export const sleepSaysEasy = () => !!sleepState()?.adv.easy;

function sleepSheet() {
  const t = today(), x = sleepState(t);
  if (!x) return sheet(`<h2>Sleep coach</h2><p>Tell Mat Coach when you get up and how much sleep you want. It works out when to stop caffeine, when to wind down and when to turn the lights out, then tracks how your nights are going.</p><button class="go wide" data-a="daysetup">Set it up</button>${tickRow('bedtime', 'I went to bed on time')}`);
  const { p, list, s, tn, adv } = x, last = s.last, tomorrow = training(addDays(t, 1)), bedTonight = R.night(addDays(t, 1))?.bed;
  const stages = last && (last.deep_min || last.rem_min) ? `<p class="dim">${[last.deep_min ? `${dur(last.deep_min)} deep` : '', last.rem_min ? `${dur(last.rem_min)} REM` : '', last.awake_min ? `${last.awake_min} min awake` : ''].filter(Boolean).join(', ')}.</p>` : '';
  sheet(`<h2>Sleep coach</h2>
<div class="card advice2 ${adv.tone}"><b>${esc(adv.title)}</b><p>${esc(adv.text)}</p>${adv.easy ? '<button data-a="sleepeasy">See easier options</button>' : ''}</div>
<h3>Tonight</h3><div class="tonight"><div><small>Last caffeine</small><b>${tn.caffeine}</b></div><div><small>Wind down</small><b>${tn.wind}</b></div><div class="key"><small>Lights out</small><b>${tn.lights}</b></div><div><small>Up at</small><b>${tn.wake}</b></div></div>
${bedTonight ? `<p class="center"><b>In bed at ${clockOf(bedTonight)}.</b> Sleep well. <button class="ghost small" data-a="bedundo">Undo</button></p>` : '<button class="go wide" data-a="bednow">I\'m going to bed</button>'}
<h3>Wind-down routine</h3><ul class="check">${[
    'Lights low, screens off or dimmed',
    'Phone on charge away from the bed',
    `Tomorrow is sorted: ${tomorrow.title ? `${esc(tomorrow.title)}, ${tomorrow.minutes} min` : 'nothing planned'}`,
    'Bedroom cool, dark and quiet',
  ].map(i => `<li>${icon('check')}${i}</li>`).join('')}</ul>
<h3>Last seven nights</h3>${bars(list, t, p.hours * 60)}
<div class="stats3"><div><b>${last?.minutes ? dur(last.minutes) : '–'}</b><small>last night</small></div><div><b>${s.avg ? dur(s.avg) : '–'}</b><small>average</small></div><div><b>${s.count ? dur(s.debt) : '–'}</b><small>short this week</small></div></div>${stages}
${last ? `<p class="dim center">Last night: ${last.bed ? clockOf(last.bed) : '?'} to ${last.wake ? clockOf(last.wake) : '?'}, from ${last.source === 'manual' ? 'your entry' : esc(last.source)}.</p>` : ''}
<div class="acts">${N.isNative() ? '<button data-a="sync">Sync from my watch</button>' : ''}<button data-a="nightedit">Enter last night</button></div>
<button class="wide" data-a="daysetup">Change wake time or sleep goal</button>
<p class="dim">This is habit coaching, not medical advice. If you regularly sleep badly however early you go to bed, or wake unrefreshed for weeks, speak to your GP.</p>${tickRow('bedtime', 'Tick bedtime myself')}`);
}
actions.bednow = () => {
  const n = now(), t = today(), evening = n.getHours() >= 12;
  // Before midday counts as the end of yesterday's evening.
  R.saveNight({ date: evening ? addDays(t, 1) : t, bed: stamp(n), source: 'manual' });
  render(); sleepSheet(); toast('Good night.');
};
actions.bedundo = () => { const d = addDays(today(), 1), n = R.night(d); if (n?.wake) R.saveNight({ date: d, bed: null }); else R.deleteNight(d); render(); sleepSheet(); };
actions.sleepeasy = () => {
  const it = training(today()).items.find(i => i.w && !i.done);
  closeSheet(); if (it) actions.ill(String(it.slot.id), document.body);
};
actions.nightedit = () => {
  const t = today(), n = R.night(t), p = R.dayPrefs();
  sheet(`<h2>Last night</h2><form data-form="night" class="grid"><label>In bed at<input name="bed" id="nt-bed" type="time" value="${n?.bed ? clockOf(n.bed) : p ? tonight(p).lights : '22:30'}" required></label><label>Up at<input name="wake" id="nt-wake" type="time" value="${n?.wake ? clockOf(n.wake) : p?.wake ?? '06:30'}" required></label><button class="go wide full">Save</button></form>`, { close: 'Cancel' });
};
forms.night = f => {
  const t = today(), bedDay = toMin(f.bed) > toMin(f.wake) ? addDays(t, -1) : t;
  R.saveNight({ date: t, bed: `${bedDay}T${f.bed}`, wake: `${t}T${f.wake}`, minutes: undefined, deep_min: null, rem_min: null, awake_min: null, source: 'manual' });
  render(); sleepSheet(); toast('Night saved.');
};

// ---- Health Connect sync: sleep, food and steps ----
interface SyncData { sleep: { start: number; end: number; deep: number; rem: number; awake: number; asleep: number; app: string }[]; days: { date: string; protein: number | null; kcal: number | null; steps: number | null }[]; }
export function applySync(data: SyncData): { nights: number; days: number } {
  let nightsN = 0;
  const best = new Map<string, SyncData['sleep'][number]>();
  for (const s of data.sleep) {
    if (s.asleep < 60 || s.asleep > 16 * 60) continue;                 // naps and impossible values are left out
    const date = iso(new Date(s.end)), cur = best.get(date);
    const garmin = (x: { app: string }) => /garmin/i.test(x.app);
    if (!cur || (garmin(s) && !garmin(cur)) || (garmin(s) === garmin(cur) && s.asleep > cur.asleep)) best.set(date, s);
  }
  for (const [date, s] of best) {
    const cur = R.night(date);
    if (cur && cur.source === 'manual' && cur.bed && cur.wake) continue; // a night you typed in yourself is kept
    R.saveNight({ date, bed: stamp(new Date(s.start)), wake: stamp(new Date(s.end)), minutes: Math.round(s.asleep), deep_min: Math.round(s.deep) || null, rem_min: Math.round(s.rem) || null, awake_min: Math.round(s.awake) || null, source: s.app || 'Health Connect' });
    nightsN++;
  }
  for (const d of data.days) R.saveHealthDay({ date: d.date, protein_g: d.protein && d.protein < 600 ? d.protein : null, kcal: d.kcal && d.kcal < 8000 ? d.kcal : null, steps: d.steps && d.steps < 100000 ? d.steps : null });
  return { nights: nightsN, days: data.days.length };
}
export async function sync(prompt: boolean): Promise<string | null> {
  const r = await N.healthSync(prompt);
  if (!r.ok) return r.data;
  const n = applySync(JSON.parse(r.data));
  R.setMeta('hc_synced', now().toISOString());
  return n.nights || n.days ? null : 'Health Connect had nothing for the last 14 days. Check that Garmin Connect is set to share with Health Connect.';
}
actions.sync = async (_, el) => {
  el.textContent = 'Syncing…';
  const err = await sync(true);
  render(); closeSheet();
  if (err) sheet(`<h2>Could not sync</h2><p class="warn">${esc(err)}</p>`); else toast('Synced from Health Connect.');
};
void clock;
