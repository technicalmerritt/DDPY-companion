// Measurements, backups, exports, settings and first-run questions.
import { S, views, actions, forms, render, sheet, closeSheet, toast, esc, $ } from './core';
import { RED_FLAGS } from './shared';
import * as R from '../repo';
import { today, fmt, short, now } from '../dates';
import { AREAS } from '../logic/swaps';
import { ROUTINES } from '../logic/weights';
import { deriveKey, newSalt, backupNow, decrypt, exportJson, exportCsvZip } from '../backup';
import { validate, replaceWith, onSaved } from '../db';
import * as N from '../native';
import profile from '../data/profile.json';

const LB = 2.2046226218;
export const stLb = (kg: number) => { const lb = kg * LB, st = Math.floor(lb / 14); return `${st} st ${(lb - st * 14).toFixed(1)} lb`; };

views.more = () => {
  const b = R.bodies(), r = R.rules(), hasKey = !!N.prefGet('bk.key'), folder = N.prefGet('bk.folder'), last = N.prefGet('bk.last'), err = N.prefGet('bk.err');
  return `<header class="top"><h1>More</h1></header><section>
<h2>Measurements</h2><div class="card">${b.length ? b.map(x => `<p class="setline"><b>${short(x.date)}</b> ${[x.weight_kg ? `${x.weight_kg} kg (${stLb(x.weight_kg)})` : '', x.waist_cm ? `waist ${x.waist_cm} cm` : ''].filter(Boolean).join(', ')}<button class="ghost small" data-a="bodydel" data-v="${x.date}" aria-label="Remove ${short(x.date)}">Remove</button></p>`).join('') : '<p class="dim">Nothing recorded yet.</p>'}<button class="wide" data-a="body">Add weight or waist</button></div>
<h2>Weights log</h2><div class="acts">${['A', 'B'].map(k => `<button data-a="weights" data-v="${k}" data-d="${today()}">${ROUTINES[k].name} today</button>`).join('')}</div>
<h2>Backups</h2><div class="card">
<p><b>${last ? `Last backup: ${fmt(last.slice(0, 10), { weekday: 'short', day: 'numeric', month: 'short' })}` : 'No backup yet'}</b>${folder ? `, to the folder "${esc(folder)}"` : ''}.</p>
${err ? `<p class="warn">The last automatic backup failed: ${esc(err)}</p>` : ''}
<p class="dim">Backups are encrypted with your passphrase. ${N.isNative() ? 'Once a folder is chosen, a fresh backup is written there on each day you use the app, keeping the newest 14.' : ''}</p>
<button class="wide" data-a="bkpass">${hasKey ? 'Change passphrase' : '1. Set a passphrase'}</button>
${N.isNative() ? `<button class="wide" data-a="bkfolder"${hasKey ? '' : ' disabled'}>${folder ? 'Change backup folder' : '2. Choose a backup folder'}</button>` : ''}
<button class="wide go" data-a="bknow"${hasKey ? '' : ' disabled'}>Back up now</button>
<button class="wide" data-a="bkrestore">Restore from a backup</button></div>
<h2>Export my data</h2><div class="acts"><button data-a="exjson">Everything as JSON</button><button data-a="excsv">Everything as CSV</button></div>
${N.isNative() ? '<h2>Health Connect</h2><div class="card"><p>See what Garmin, Cronometer and your other apps have put into Health Connect over the last 14 days. This only looks: nothing is imported or changed yet.</p><button class="wide" data-a="hc">Check Health Connect</button></div>' : ''}
<h2>About me</h2><div class="card"><p><b>Injuries:</b> ${r.injuries.length ? esc(r.injuries.join(', ')) : 'none recorded'}.</p><p><b>Cuff workouts:</b> ${r.cuffsOn ? 'on' : 'off'}.</p><button class="wide" data-a="settings">Change</button></div>
<h2>About Mat Coach</h2><div class="card"><p>Mat Coach plans and tracks training. It does not give medical advice or diagnose anything.</p>${RED_FLAGS}<p class="dim">Version ${esc(N.appVersion())}. Your data stays on this phone: the app has no internet access.</p></div>
</section>`;
};

// ---- measurements ----
actions.body = () => sheet(`<h2>Weight and waist</h2><form data-form="body" class="grid">
<label class="full">Date<input id="bd-date" name="date" type="date" value="${S.tab === 'today' ? S.date : today()}" max="${today()}" required></label>
<label>Weight, kg<input id="bd-kg" name="kg" type="number" inputmode="decimal" step="0.1" min="30" max="300"></label>
<div class="pair"><label>or stone<input id="bd-st" name="st" type="number" inputmode="numeric" min="4" max="45"></label><label>lb<input id="bd-lb" name="lb" type="number" inputmode="decimal" step="0.1" min="0" max="13.9"></label></div>
<label class="full">Waist, cm<input id="bd-waist" name="waist" type="number" inputmode="decimal" step="0.1" min="40" max="250"></label>
<p id="bd-err" class="warn full" role="alert" hidden></p><button class="go wide full">Save</button></form>`, { close: 'Cancel' });
forms.body = f => {
  const kg = f.kg ? Number(f.kg) : f.st ? (Number(f.st) * 14 + Number(f.lb || 0)) / LB : null, waist = f.waist ? Number(f.waist) : null;
  if (kg === null && waist === null) { const e = $('bd-err'); e.textContent = 'Enter a weight or a waist measurement.'; e.hidden = false; return; }
  R.saveBody({ date: f.date, weight_kg: kg === null ? null : Math.round(kg * 10) / 10, waist_cm: waist });
  closeSheet(); render(); toast('Saved.');
};
actions.bodydel = v => { R.deleteBody(v); render(); };

// ---- first run and settings ----
const aboutForm = (first: boolean) => {
  const r = R.rules();
  return `<form data-form="about" class="grid"><input type="hidden" name="first" value="${first ? 1 : ''}">
<fieldset class="full"><legend>Any injuries or areas to protect?</legend><div class="chips tight">${AREAS.map(a => `<label class="chip"><input type="checkbox" name="inj-${a}"${r.injuries.includes(a) ? ' checked' : ''}><span>${a}</span></label>`).join('')}</div><p class="dim">Workouts focused on these are kept out of swaps and flagged in your plan.</p></fieldset>
<label class="full">Medical conditions, or movements to avoid<textarea id="ab-cond" name="conditions" rows="2" placeholder="Optional. Only you can see this.">${esc(R.meta('conditions', ''))}</textarea></label>
<label class="full">I've trained every day since<input id="ab-streak" name="streak" type="date" max="${today()}" value="${esc(R.meta<string | null>('streak_start', first ? profile.streak_start : null) ?? '')}"></label>
${first ? '' : `<label class="chip full"><input type="checkbox" name="cuffs"${r.cuffsOn ? ' checked' : ''}><span>Turn on PowerCuffs and other blood flow restriction workouts</span></label><p class="warn full">Blood flow restriction is not right for everyone. Check with a doctor before turning this on.</p>`}
<button class="go wide full">${first ? 'Start' : 'Save'}</button></form>`;
};
export const onboarding = () => sheet(`<h2>Before your first session</h2><p>Mat Coach plans and tracks your training. It can't give medical advice, so check anything you're unsure of with a GP or physio.</p>${RED_FLAGS}${aboutForm(true)}`, { locked: true });
actions.settings = () => sheet(`<h2>About me</h2>${aboutForm(false)}`, { close: 'Cancel' });
forms.about = f => {
  R.setMeta('injuries', AREAS.filter(a => f[`inj-${a}`]));
  R.setMeta('conditions', f.conditions.trim());
  R.setMeta('streak_start', f.streak || null);
  if (!f.first) R.setMeta('cuffs_on', !!f.cuffs);
  R.setMeta('onboarded', true);
  closeSheet(); render(); if (!f.first) toast('Saved.');
};

// ---- backups ----
const b64 = N.toB64, un64 = N.fromB64;
const keyPair = () => ({ key: un64(N.prefGet('bk.key')!), salt: un64(N.prefGet('bk.salt')!) });
const fileName = () => `mat-coach-${today()}.mcbak`;
actions.bkpass = () => sheet(`<h2>Backup passphrase</h2><p>Backups can only be opened with this passphrase. <b>Write it down somewhere safe:</b> it can't be recovered.</p><form data-form="bkpass" class="grid"><label class="full">Passphrase, 10 characters or more<input id="bk-p1" name="p1" type="password" minlength="10" required autocomplete="new-password"></label><label class="full">Type it again<input id="bk-p2" name="p2" type="password" required autocomplete="new-password"></label><p id="bk-err" class="warn full" role="alert" hidden></p><button class="go wide full">Save passphrase</button></form>`, { close: 'Cancel' });
forms.bkpass = async (f, form) => {
  const e = $('bk-err');
  if (f.p1 !== f.p2) { e.textContent = 'The two passphrases do not match.'; e.hidden = false; return; }
  form.querySelector('button')!.textContent = 'Working…';
  const salt = newSalt(), key = await deriveKey(f.p1, salt);
  N.prefSet('bk.key', b64(key)); N.prefSet('bk.salt', b64(salt));
  closeSheet(); render(); toast('Passphrase saved.');
};
actions.bkfolder = async () => {
  const name = await N.pickBackupFolder();
  if (!name) return toast('No folder chosen.');
  N.prefSet('bk.folder', name); N.prefSet('bk.day', '');
  render(); void autoBackup();
};
async function writeToFolder(): Promise<string | null> {
  const { key, salt } = keyPair();
  const err = N.writeBackup(fileName(), await backupNow(key, salt), 14);
  N.prefSet('bk.err', err ?? '');
  if (!err) { N.prefSet('bk.day', today()); N.prefSet('bk.last', now().toISOString()); }
  return err;
}
actions.bknow = async () => {
  if (N.prefGet('bk.folder')) {
    const err = await writeToFolder(); render();
    return toast(err ? `Backup failed: ${err}` : 'Backed up to your folder.');
  }
  const { key, salt } = keyPair();
  const ok = await N.saveFile(fileName(), 'application/octet-stream', await backupNow(key, salt));
  if (ok) N.prefSet('bk.last', now().toISOString());
  render(); toast(ok ? 'Backup saved.' : 'Backup was not saved.');
};
let busy = false, timer = 0;
/** One backup a day, a few seconds after the first change, once a folder and passphrase are set. */
async function autoBackup() {
  if (busy || !N.isNative() || !N.prefGet('bk.key') || !N.prefGet('bk.folder') || N.prefGet('bk.day') === today()) return;
  busy = true;
  try { await writeToFolder(); } finally { busy = false; }
}
onSaved(() => { clearTimeout(timer); timer = window.setTimeout(() => void autoBackup(), 3000); });

let restoreBytes: Uint8Array | null = null;
actions.bkrestore = async () => {
  const file = await N.pickFile();
  if (!file) return;
  restoreBytes = file;
  sheet(`<h2>Restore a backup</h2><p class="warn"><b>This replaces everything in the app</b> with what is in the backup file.</p><form data-form="restore" class="grid"><label class="full">Backup passphrase<input id="rs-pass" name="pass" type="password" required autocomplete="off"></label><p id="rs-err" class="warn full" role="alert" hidden></p><button class="go wide full">Restore</button></form>`, { close: 'Cancel' });
};
forms.restore = async (f, form) => {
  const e = $('rs-err'), btn = form.querySelector('button')!;
  btn.textContent = 'Working…';
  try {
    const bytes = await decrypt(restoreBytes!, f.pass);
    const bad = validate(bytes);
    if (bad) throw new Error(bad);
    replaceWith(bytes); R.clearCache();
    restoreBytes = null; S.tab = 'today'; S.date = today();
    closeSheet(); render(true); toast('Backup restored.');
  } catch (x) { e.textContent = (x as Error).message; e.hidden = false; btn.textContent = 'Restore'; }
};
actions.exjson = async () => toast((await N.saveFile(`mat-coach-${today()}.json`, 'application/json', new TextEncoder().encode(exportJson()))) ? 'Export saved.' : 'Export was not saved.');
actions.excsv = async () => toast((await N.saveFile(`mat-coach-${today()}-csv.zip`, 'application/zip', exportCsvZip())) ? 'Export saved.' : 'Export was not saved.');

// ---- Health Connect check ----
actions.hc = async (_, el) => {
  el.textContent = 'Checking…';
  const r = await N.healthCheck();
  el.textContent = 'Check Health Connect';
  if (!r.ok) return sheet(`<h2>Health Connect</h2><p class="warn">${esc(r.data)}</p>`);
  const d = JSON.parse(r.data) as { days: number; types: { name: string; count: number; more: boolean; apps: string[]; error?: string }[] };
  sheet(`<h2>Health Connect, last ${d.days} days</h2><p class="dim">Which apps have written each kind of data. Nothing has been imported.</p>${d.types.map(t => `<div class="card"><b>${esc(t.name)}</b><p>${t.error ? `Could not read: ${esc(t.error)}` : t.count ? `${t.count}${t.more ? '+' : ''} records from ${esc(t.apps.join(', '))}` : 'No data'}</p></div>`).join('')}<button class="wide" data-a="hccopy" data-v="${esc(d.types.map(t => `${t.name}: ${t.error ?? `${t.count}${t.more ? '+' : ''} (${t.apps.join(', ')})`}`).join('\n'))}">Copy this list</button>`);
};
actions.hccopy = async (v, el) => { el.textContent = (await N.copy(v)) ? 'Copied' : 'Could not copy'; };
