import { openDb } from './db';
import { store } from './native';
import { seed, isSeeded } from './seed';
import { setNow } from './dates';
import { meta, setMeta } from './repo';
import profile from './data/profile.json';
import { sync, applySync } from './ui/daily';
import { isNative } from './native';
import { S, boot, render } from './ui/core';
import './ui/today'; import './ui/library'; import './ui/plan'; import './ui/weights';
import { onboarding } from './ui/more';
import { today } from './dates';
import { pose, POSE_NAMES } from './ui/gfx';

async function main() {
  // Development switch: ?today=2027-01-06 pins the date.
  const pin = new URLSearchParams(location.search).get('today');
  if (pin) { const [y, m, d] = pin.split('-').map(Number); const t0 = Date.now(); setNow(() => new Date(new Date(y, m - 1, d, 9).getTime() + Date.now() - t0)); }
  try {
    await openDb(store, 'sql-wasm.wasm');
    if (!isSeeded()) seed();
  } catch (e) {
    document.getElementById('app')!.innerHTML = `<section><h1>Mat Coach could not open its data</h1><p>${String((e as Error).message ?? e).replace(/</g, '&lt;')}</p><p>Nothing has been changed. Close the app and open it again. If this keeps happening, restore your latest backup.</p></section>`;
    return;
  }
  if (meta<number | null>('protein_target', null) === null) setMeta('protein_target', profile.protein_target);
  S.date = today();
  if (pin) (window as any).MatCoachTest = { applySync, pose, POSE_NAMES };            // test hook, only with the pinned clock
  boot(); render();
  if (!meta('onboarded', false)) onboarding();
  // Once Health Connect has been synced by hand, refresh quietly on each open.
  if (isNative() && meta<string | null>('hc_synced', null)) void sync(false).then(() => render());
}
void main();
