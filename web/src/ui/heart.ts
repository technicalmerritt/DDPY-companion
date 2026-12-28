// Live heart rate from a watch or strap, recorded against the running session and repeated to another device.
import { actions, ticks, render, sheet, sheetOpen, toast, esc } from './core';
import { icon } from './gfx';
import * as R from '../repo';
import * as N from '../native';
import { now } from '../dates';

export const H = {
  state: 'off' as 'off' | 'scanning' | 'connecting' | 'on',
  name: '', error: '', bpm: 0, at: 0,
  found: [] as { name: string; address: string }[],
  relay: false, subs: 0, relayError: '',
  samples: [] as number[][],          // [seconds since the session started, bpm]
};
const timerStart = () => R.meta<{ start: number } | null>('timer', null)?.start ?? 0;
const fresh = () => H.state === 'on' && now().getTime() - H.at < 8000;
export const liveBpm = () => (fresh() ? H.bpm : 0);

N.on('hr.state', d => {
  const s = JSON.parse(d); H.state = s.state; H.error = s.error ?? ''; if (s.name) H.name = s.name;
  if (s.state === 'on' && s.address) { N.prefSet('hr.addr', s.address); N.prefSet('hr.name', H.name); }
  if (s.state === 'off') H.bpm = 0;
  refresh();
});
N.on('hr.found', d => { const f = JSON.parse(d); if (!H.found.some(x => x.address === f.address)) { H.found.push(f); refresh(); } });
N.on('hr.bpm', d => {
  const b = Number(d); if (!(b > 25 && b < 240)) return;               // impossible readings are dropped
  const first = !fresh();
  H.bpm = b; H.at = now().getTime(); if (H.state !== 'on') H.state = 'on';
  const t0 = timerStart();
  if (t0) {
    const t = Math.round((H.at - t0) / 1000), last = H.samples[H.samples.length - 1];
    if (!last || t - last[0] >= 5) H.samples.push([t, b]);
  }
  if (first) refresh(); else paint();
});
N.on('hr.relay', d => {
  const s = JSON.parse(d), was = H.subs;
  H.relay = s.on; H.subs = s.subs ?? 0; H.relayError = s.error ?? '';
  if (H.subs > was) { toast('Your iPad is now receiving heart rate.'); offerStart(); }
  refresh();
});
function paint() { document.querySelectorAll<HTMLElement>('[data-bpm]').forEach(el => { el.textContent = liveBpm() ? String(H.bpm) : '--'; }); }
ticks.push(paint);
let onSheet = false;
function refresh() { if (onSheet && sheetOpen()) hrSheet(); else render(); }

/** Called when a timed session is saved: returns what was recorded and clears it. */
export function takeHr(): { avg: number; max: number; samples: number[][] } | null {
  const s = H.samples; H.samples = [];
  if (s.length < 6) return null;                                       // under half a minute is not a recording
  return { avg: Math.round(s.reduce((a, x) => a + x[1], 0) / s.length), max: Math.max(...s.map(x => x[1])), samples: s };
}
export const dropHr = () => { H.samples = []; };

/** When the iPad starts listening and nothing is being timed, offer to start today's session. */
let offer: (() => void) | null = null;
export const onRelayStart = (f: () => void) => { offer = f; };
function offerStart() { if (!timerStart()) offer?.(); }

export const hrChip = () => N.hrSupported() || H.state === 'on'
  ? `<button class="hrchip${liveBpm() ? ' live' : ''}" data-a="hr">${icon('heart')}<b data-bpm>${liveBpm() ? H.bpm : '--'}</b><small>${H.state === 'on' ? (H.subs ? 'bpm, sent to iPad' : 'bpm') : 'Connect heart rate'}</small></button>` : '';

export function hrSheet() {
  onSheet = true;
  const saved = N.prefGet('hr.addr'), savedName = N.prefGet('hr.name') || 'your watch';
  const body = H.state === 'on'
    ? `<div class="bpm"><b data-bpm>${liveBpm() ? H.bpm : '--'}</b><small>beats a minute, from ${esc(H.name || 'your watch')}</small></div>
<div class="card"><b>Repeat to the iPad</b><p>${H.relay
      ? (H.subs ? 'The iPad is connected and receiving your heart rate.' : 'Broadcasting. On the iPad, open DDPY\'s heart rate monitor settings and choose this phone from the list. It appears under the phone\'s Bluetooth name.')
      : 'Mat Coach can pass the signal on, so DDPY on your iPad sees this phone as a heart rate monitor while Mat Coach records the session too.'}</p>
${H.relayError ? `<p class="warn">${esc(H.relayError)}</p>` : ''}<button class="${H.relay ? '' : 'go'}" data-a="hrrelay" data-v="${H.relay ? '0' : '1'}">${H.relay ? 'Stop repeating' : 'Start repeating to the iPad'}</button></div>
<p class="dim">${timerStart() ? `Recording against your running session (${H.samples.length} readings so far).` : 'Press Start on today\'s workout and your heart rate is recorded with it.'} Keep Mat Coach open on the phone while you train: the screen stays on.</p>
<button class="ghost wide" data-a="hrstop">Disconnect</button>`
    : `<ol class="steps2"><li><b>On your Garmin</b>, turn on heart rate broadcasting. On most watches it is under Settings, Sensors, Wrist Heart Rate, Broadcast Heart Rate, or in the controls menu.</li><li><b>Here</b>, find the watch and tap it.</li><li><b>Then</b> switch on repeating so the iPad can see it too.</li></ol>
${H.error ? `<p class="warn">${esc(H.error)}</p>` : ''}
${H.state === 'connecting' ? `<p class="center"><b>Connecting to ${esc(H.name || 'your watch')}…</b></p>` : ''}
${saved && H.state === 'off' ? `<button class="go wide" data-a="hrpick" data-v="${esc(saved)}" data-n="${esc(savedName)}">Connect to ${esc(savedName)}</button>` : ''}
<button class="${saved ? '' : 'go '}wide" data-a="hrscan"${H.state === 'scanning' ? ' disabled' : ''}>${H.state === 'scanning' ? 'Looking for heart rate devices…' : 'Find my watch'}</button>
${H.found.map(f => `<button class="wide" data-a="hrpick" data-v="${esc(f.address)}" data-n="${esc(f.name)}">${esc(f.name)}</button>`).join('')}
${H.state === 'scanning' && !H.found.length ? '<p class="dim center">Nothing found yet. The watch must be broadcasting.</p>' : ''}`;
  sheet(`<h2>Heart rate</h2>${N.hrSupported() ? body : '<p>Live heart rate works in the Android app on Android 12 or newer.</p>'}
<p class="dim">Experimental. Heart rate is for pacing and your records. Mat Coach never uses calories burned to change food targets.</p>`);
}
actions.hr = () => hrSheet();
actions.hrscan = () => { H.found = []; H.error = ''; H.state = 'scanning'; N.hrScan(); hrSheet(); };
actions.hrpick = (v, el) => { H.name = el.dataset.n || ''; H.state = 'connecting'; H.error = ''; N.hrConnect(v); hrSheet(); };
actions.hrstop = () => { N.hrStop(); H.state = 'off'; H.relay = false; H.subs = 0; H.bpm = 0; hrSheet(); };
actions.hrrelay = v => { N.hrRelay(v === '1'); };
const baseClose = actions.close;
actions.close = (v, el) => { onSheet = false; baseClose(v, el); };
