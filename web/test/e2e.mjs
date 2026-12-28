// Browser tests of the built app: the things that must work with one hand on a phone.
import { serve } from './serve.mjs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const dist = fileURLToPath(new URL('../dist', import.meta.url));
const server = await serve(dist), browser = await chromium.launch();
const errors = [];
async function fresh(day = '2027-01-06') {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-GB', acceptDownloads: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`${server.url}/?today=${day}`);
  return page;
}
const start = async p => { await p.waitForSelector('dialog[open] form[data-form=about]'); await p.click('dialog .go'); };
const text = (p, sel) => p.locator(sel).first().innerText();
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

test('asks about injuries before anything else, and cannot be skipped', async () => {
  const p = await fresh();
  await p.waitForSelector('dialog[open]');
  assert.match(await text(p, 'dialog'), /injuries or areas to protect/);
  assert.match(await text(p, 'dialog'), /call 999/);
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('dialog[open]').count(), 1);
  await p.check('input[name=inj-shoulders]', { force: true });
  await p.click('dialog .go');
  await p.click('nav [data-v=more]');
  assert.match(await text(p, '#app'), /Injuries: shoulders/);
});

test('logs a workout in two taps from the Today screen', async () => {
  const p = await fresh(); await start(p);
  assert.match(await text(p, '.hero h1'), /Strength Builder 2\.0/);
  await p.click('[data-a=done]');              // tap 1
  await p.click('[data-a=eff][data-v="6"]');   // tap 2
  assert.match(await text(p, '.saved'), /Strength Builder 2\.0 saved\s*Effort 6 out of 10/);
  assert.equal(await p.locator('.score [aria-pressed=true]').count(), 1); // yoga ticks itself
  await p.reload();                             // and it is still there after closing the app
  assert.match(await text(p, '.saved'), /Effort 6 out of 10/);
  assert.equal(await p.locator('dialog[open]').count(), 0);
});

test('keeps the run visible and counts good weeks', async () => {
  const p = await fresh(); await start(p);
  assert.match(await text(p, '.ring.flame'), /78\s*days in a row/);   // earlier days are taken on trust
  await p.click('[data-a=done]'); await p.click('[data-a=eff][data-v="5"]');
  assert.match(await text(p, '.ring.flame'), /79\s*days in a row/);
  for (const k of ['protein', 'food_logged', 'walk', 'bedtime']) await p.click(`[data-a=sc][data-v=${k}]`);
  assert.match(await text(p, '.rings'), /5\s*of 35 this week/);
});

test('swaps, short on time and not feeling great never change the plan silently', async () => {
  const p = await fresh(); await start(p);
  await p.click('[data-a=swap]');
  assert.match(await text(p, 'dialog'), /Easier[\s\S]*Shorter/);
  await p.click('dialog [data-a=use] >> nth=0');
  assert.match(await text(p, '.hero .why'), /Your swap/);
  await p.click('[data-a=swap]'); await p.click('[data-a=unswap]');
  assert.match(await text(p, '.hero h1'), /Strength Builder 2\.0/);
  await p.click('[data-a=short]');
  const mins = await p.locator('dialog .mins').allInnerTexts();
  assert.ok(mins.length > 0 && mins.every(m => parseInt(m) < 20), `under 20: ${mins}`);
  assert.doesNotMatch(await text(p, 'dialog'), /Quick HIIT/);       // level 5 is held back in the first four weeks
  await p.click('[data-a=close]');
  await p.click('[data-a=ill]');
  assert.match(await text(p, 'dialog'), /call 999/);
});

test('times a session and saves its length', async () => {
  const p = await fresh(); await start(p);
  await p.click('[data-a=start]');
  assert.match(await text(p, 'dialog'), /Timer running[\s\S]*Strength Builder 2\.0/);
  await p.click('[data-a=close]');
  assert.match(await text(p, '.timerbar'), /Timer running/);
  await p.reload();                                                   // the timer survives leaving the app
  await p.click('.timerbar [data-a=finish]'); await p.click('[data-a=eff][data-v="7"]');
  assert.equal(await p.locator('.timerbar').count(), 0);
  assert.match(await text(p, '.saved'), /Effort 7/);
});

test('asks about pain and responds to pain above 3', async () => {
  const p = await fresh(); await start(p);
  await p.click('[data-a=done]'); await p.click('[data-a=eff][data-v="6"]');
  await p.click('[data-a=details]');
  await p.check('input[name=pain][value="5"]', { force: true });
  await p.selectOption('#dt-area', 'knees');
  await p.fill('#dt-note', 'Left knee on lunges'); await p.fill('#dt-avg_hr', '128'); await p.fill('#dt-calories', '410'); await p.fill('#dt-minutes', '43');
  await p.click('dialog .go');
  assert.match(await text(p, 'dialog'), /difficulty stays where it is for your knees[\s\S]*call 999/);
  await p.click('[data-a=close]');
  await p.click('nav [data-v=library]'); await p.fill('#q', 'Strength Builder'); await p.click('#list .row');
  assert.match(await text(p, 'dialog'), /Times done\s*1[\s\S]*128 bpm[\s\S]*9\.5[\s\S]*Left knee on lunges/);
});

test('logs a weights set in under five seconds, with last time filled in', async () => {
  const p = await fresh('2027-01-04'); await start(p);
  assert.match(await text(p, '.hero h1'), /Weights A \+\s*Red Hot Core\+/);
  await p.click('[data-a=weights]');
  assert.match(await text(p, '.ex.open'), /One-arm row[\s\S]*2 × 10 to 20 each side[\s\S]*First session/);
  await p.click('[data-a=saveset]');
  assert.match(await text(p, '#toast'), /Enter the weight first/);     // nothing is guessed for the first ever set
  await p.fill('.ex.open input[data-k=w]', '10'); await p.locator('.ex.open input[data-k=w]').blur();
  await p.click('.ex.open [data-a=bump][data-k=reps][data-v="1"]');
  await p.click('[data-a=saveset]');
  assert.match(await text(p, '.ex.open .setline'), /Set 1\s*10 kg × 11/);
  assert.equal(await p.locator('#rest').isVisible(), true);            // the rest timer starts itself
  const t0 = Date.now();
  await p.click('[data-a=saveset]');                                   // set 2: one tap
  const took = Date.now() - t0;
  assert.ok(took < 5000, `one-tap set took ${took} ms`);
  assert.match(await text(p, '.exhead .count.full'), /2\/2/);
  assert.match(await text(p, '.ex.open'), /Slow push-up/);             // moves on to the next exercise
  await p.click('[data-a=tab][data-v=today] >> nth=0');
  assert.match(await text(p, '.hero'), /Continue Weights A\s*2 of 8 sets done/);

  // Friday's Weights B shares the row, so Monday's numbers are waiting.
  await p.goto(`${server.url}/?today=2027-01-08`);
  await p.click('[data-a=weights]');
  await p.click('[data-a=exopen][data-v="2"]');
  assert.match(await text(p, '.ex.open'), /Add a rep where you can\. Last time: 11, 11\./);
  assert.equal(await p.inputValue('.ex.open input[data-k=w]'), '10');
  assert.equal(await p.inputValue('.ex.open input[data-k=reps]'), '11');
});

test('library: search, filters, add and edit', async () => {
  const p = await fresh(); await start(p);
  await p.click('nav [data-v=library]');
  assert.match(await text(p, '#list'), /46 of 46 workouts/);
  await p.fill('#q', 'stretch'); assert.match(await text(p, '#list'), /4 of 46/);
  await p.fill('#q', ''); await p.selectOption('#f-min', '20'); await p.selectOption('#f-load', 'easy');
  assert.match(await text(p, '#list'), /1 of 46[\s\S]*Santa/);
  await p.click('[data-a=fclear]'); await p.click('[data-a=ftoggle][data-v=never]');
  assert.match(await text(p, '#list'), /46 of 46/);
  await p.click('[data-a=edit]');
  await p.fill('#w-title', 'Diamond Cutter 2.0'); await p.click('dialog .go');
  assert.match(await text(p, '#w-err'), /already have a workout/);
  await p.fill('#w-title', 'Morning Wake Up'); await p.fill('#w-min', '12'); await p.selectOption('#w-load', 'easy'); await p.click('dialog .go');
  await p.click('[data-a=fclear]');
  assert.match(await text(p, '#list'), /47 of 47/);
  await p.fill('#q', 'PowerCuffs'); await p.click('#list .row');
  assert.match(await text(p, 'dialog'), /Switched off[\s\S]*check with a doctor/);
});

test('a workout tagged from its title asks to be confirmed after it is first done', async () => {
  const p = await fresh('2027-01-04'); await start(p);
  await p.click('[data-a=done]'); await p.click('[data-a=eff][data-v="6"]');     // Red Hot Core+ is a "title" guess
  assert.match(await text(p, 'dialog'), /are these right\?[\s\S]*Red Hot Core\+/);
  await p.selectOption('#tg1', '2'); await p.click('dialog .go');
  await p.click('nav [data-v=library]'); await p.fill('#q', 'Red Hot Core+'); await p.click('#list .row');
  assert.match(await text(p, 'dialog'), /Level 2[\s\S]*From your own experience/);
});

test('plan: shows all 13 weeks and warns before breaking a limit', async () => {
  const p = await fresh(); await start(p);
  await p.click('nav [data-v=plan]');
  assert.match(await text(p, '.sum'), /2 hard, 2 weights, 1 medium, 2 easy/);
  assert.equal(await p.locator('.dots button').count(), 13);
  await p.click('.dayrow >> nth=3');                                   // Thursday, Core Fusion
  await p.click('[data-a=pmove]'); await p.click('[data-a=pmoveto] >> nth=4');   // swap with Saturday's Diamond Cutter
  assert.match(await text(p, 'dialog'), /breaks one of your limits[\s\S]*Hard days back to back: Wed and Thu/);
  await p.click('[data-a=pforce]');
  assert.match(await text(p, '.dayrow >> nth=3'), /Diamond Cutter 2\.0/);
  assert.match(await text(p, '#app .warn'), /back to back/);
  await p.click('[data-a=pweek][data-v="12"]');
  assert.match(await text(p, '#app'), /Finale · week 13 of 13[\s\S]*Strength test[\s\S]*Living in the Red Zone/);
});

test('before the plan starts, anything logged still counts', async () => {
  const p = await fresh('2026-12-29'); await start(p);
  assert.match(await text(p, '.hero'), /Your plan starts Monday 4 January[\s\S]*6 days to go/);
  await p.click('[data-a=logother]'); await p.fill('#pq', 'fitmas'); await p.click('#plist .row');
  await p.click('[data-a=eff][data-v="3"]');
  assert.match(await text(p, '.saved'), /DDPY Stretch: Fitmas Mix/);
});

test('weight is never pre-filled, and takes kg or stone and pounds', async () => {
  const p = await fresh('2027-01-04'); await start(p);
  await p.click('[data-a=body]');
  assert.equal(await p.inputValue('#bd-kg'), '');
  await p.fill('#bd-st', '14'); await p.fill('#bd-lb', '4'); await p.fill('#bd-waist', '101'); await p.click('dialog .go');
  await p.click('nav [data-v=more]');
  assert.match(await text(p, '#app'), /4 Jan\s*90\.7 kg \(14 st 4\.0 lb\), waist 101 cm/);
});

test('backs up, then restores into a clean install', async () => {
  const p = await fresh(); await start(p);
  await p.click('[data-a=done]'); await p.click('[data-a=eff][data-v="8"]');
  await p.click('nav [data-v=more]');
  await p.click('[data-a=bkpass]'); await p.fill('#bk-p1', 'correct horse battery'); await p.fill('#bk-p2', 'correct horse battery'); await p.click('dialog .go');
  await p.waitForSelector('dialog[open]', { state: 'detached' });
  const dl = p.waitForEvent('download');
  await p.click('[data-a=bknow]');
  const file = join(mkdtempSync(join(tmpdir(), 'mc-')), 'backup.mcbak');
  await (await dl).saveAs(file);
  assert.ok(!readFileSync(file).includes('Strength Builder'), 'backup must be encrypted');

  const q = await fresh(); await start(q);                              // a brand-new install
  assert.equal(await q.locator('.saved').count(), 0);
  await q.click('nav [data-v=more]');
  const chooser = q.waitForEvent('filechooser');
  await q.click('[data-a=bkrestore]');
  await (await chooser).setFiles(file);
  await q.fill('#rs-pass', 'wrong one'); await q.click('dialog .go');
  await q.waitForSelector('#rs-err:not([hidden])');
  assert.match(await text(q, '#rs-err'), /Wrong passphrase/);
  await q.fill('#rs-pass', 'correct horse battery'); await q.click('dialog .go');
  await q.waitForSelector('.saved');
  assert.match(await text(q, '.saved'), /Strength Builder 2\.0 saved\s*Effort 8 out of 10/);
  await q.reload();
  assert.match(await text(q, '.saved'), /Effort 8 out of 10/);
});

test('exports everything as JSON', async () => {
  const p = await fresh(); await start(p);
  await p.click('[data-a=done]'); await p.click('[data-a=eff][data-v="4"]');
  await p.click('nav [data-v=more]');
  const dl = p.waitForEvent('download');
  await p.click('[data-a=exjson]');
  const file = join(mkdtempSync(join(tmpdir(), 'mc-')), 'x.json');
  await (await dl).saveAs(file);
  const j = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(j.tables.session[0].title, 'Strength Builder 2.0');
  assert.equal(j.tables.plan_slot.length, 114);
});

test('fits a small phone with no sideways scrolling', async () => {
  const p = await fresh(); await start(p);
  await p.setViewportSize({ width: 360, height: 740 });
  for (const tab of ['today', 'library', 'plan', 'more']) {
    await p.click(`nav [data-v=${tab}]`);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 360, tab);
  }
});

let failed = 0;
for (const [name, fn] of tests) {
  const before = errors.length;
  try { await fn(); if (errors.length > before) throw new Error('page errors: ' + errors.slice(before).join(' | ')); console.log('  ✓', name); }
  catch (e) { failed++; console.log('  ✗', name, '\n     ', String(e.message).split('\n').slice(0, 6).join('\n      ')); }
}
await browser.close(); server.close();
console.log(failed ? `${failed} of ${tests.length} failed` : `all ${tests.length} passed`);
process.exit(failed ? 1 : 0);
