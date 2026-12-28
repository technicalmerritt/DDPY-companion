import { describe, it, expect, beforeEach } from 'vitest';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, all, one, validate, replaceWith, exportBytes, type Store } from '../src/db';
import { seed } from '../src/seed';
import * as R from '../src/repo';
import { setNow, addDays, dow } from '../src/dates';
import { planDays, PLAN_START } from '../src/data/plan90';
import { swaps, underTwenty, allowed, needsCuffs, hitsArea, alternatives } from '../src/logic/swaps';
import { weekWarnings, type DayLoad } from '../src/logic/limits';
import { streak, goodWeeks } from '../src/logic/streaks';
import { advice, EXERCISES, ROUTINES, targetSets } from '../src/logic/weights';
import { deriveKey, newSalt, encrypt, decrypt, exportJson, exportCsvZip, tableCsv } from '../src/backup';
import type { LiftSet } from '../src/types';

const mem = (): Store & { bytes: Uint8Array | null } => ({ bytes: null, load() { return this.bytes; }, save(b) { this.bytes = b; return true; } });
let s: ReturnType<typeof mem>;
beforeEach(async () => {
  setNow(() => new Date(2027, 0, 6, 9)); // Wednesday of week 1
  s = mem(); await openDb(s); R.clearCache(); seed();
});
const set = (reps: number, o: Partial<LiftSet> = {}): LiftSet => ({ id: 0, date: '', routine: 'A', exercise: 'x', set_no: 1, weight_kg: 10, reps, lowering_s: 2, pause_s: 0, reps_left: 2, ...o });

describe('seed', () => {
  it('loads all 46 workouts and a 90-day plan from Monday 4 January to Saturday 3 April 2027', () => {
    expect(R.workouts()).toHaveLength(46);
    const p = R.plan()!;
    expect([p.start_date, p.end_date]).toEqual(['2027-01-04', '2027-04-03']);
    expect(dow(p.start_date)).toBe(0); expect(dow(p.end_date)).toBe(5);
    expect(one('SELECT COUNT(DISTINCT date) n FROM plan_slot')!.n).toBe(90);
  });
  it('matches the plan table', () => {
    const t = (d: string) => R.slotsOn(d).map(x => x.kind === 'weights' ? 'W' + x.routine : R.W(x.catalogue_id)!.title);
    expect(t('2027-01-04')).toEqual(['WA', 'Red Hot Core+']);
    expect(t('2027-01-06')).toEqual(['Strength Builder 2.0']);
    expect(t('2027-01-08')).toEqual(['WB', 'DDPY Stretch: Vol. 1']);
    expect(t('2027-02-03')).toEqual(['JACKED Back & Biceps 03']);       // day 31, first week of block 2
    expect(t('2027-02-10')).toEqual(['JACKED Chest & Triceps 05']);     // alternates the next week
    expect(t('2027-02-06')).toEqual(['Double Black Diamond 2.0']);
    expect(t('2027-03-03')).toEqual(['Terrible 10s']);                  // day 59
    expect(t('2027-03-13')).toEqual(['BeastCore w Haydn & Lucy']);
    expect(R.W(R.slotsOn('2027-03-04')[0].alt_catalogue_id)!.title).toBe('Beast Mode w Haydn');
    expect(t('2027-03-29')).toEqual(['WT']);
    expect(t('2027-04-03')).toEqual(['Living in the Red Zone']);
    expect(R.phaseOn('2027-03-29')!.name).toBe('Finale');
  });
  it('keeps the hand-entered plan inside the hard limits, apart from the agreed Thursday option', () => {
    const load = (d: string): DayLoad => {
      const sl = R.slotsOn(d); if (!sl.length) return 'none';
      const ws = sl.filter(x => x.kind === 'ddpy').map(x => R.W(x.catalogue_id)!);
      if (ws.some(w => w.load_type === 'hard')) return 'hard';
      if (sl.some(x => x.kind === 'weights')) return 'weights';
      return ws.some(w => w.load_type === 'medium') ? 'medium' : 'easy';
    };
    for (let w = 0; w < 13; w++) {
      const mon = addDays(PLAN_START, w * 7);
      const week = [0, 1, 2, 3, 4, 5, 6].map(i => load(addDays(mon, i)));
      expect(weekWarnings(week, load(addDays(mon, -1)), load(addDays(mon, 7)), w >= 8 && w < 12), `week ${w + 1}`).toEqual([]);
    }
    const early = all<any>("SELECT w.title FROM plan_slot s JOIN workout_catalogue w ON w.id=s.catalogue_id WHERE s.date<? AND w.level=5", [addDays(PLAN_START, 28)]);
    expect(early).toEqual([]);
  });
});

describe('sessions', () => {
  it('saves a session against its plan slot and removes it again', () => {
    const sl = R.slotsOn('2027-01-06')[0];
    const id = R.logSession({ date: '2027-01-06', catalogue_id: sl.catalogue_id, title: 'Strength Builder 2.0', slot_id: sl.id, effort: 6 });
    expect(R.sessionsOn('2027-01-06')).toHaveLength(1);
    expect(R.slot(sl.id)!.status).toBe('done');
    expect(R.score('2027-01-06').yoga).toBe(true);
    R.deleteSession(id);
    expect(R.slot(sl.id)!.status).toBe('planned');
  });
  it('does not store the same date, title and duration twice', () => {
    const a = R.logSession({ date: '2027-01-06', catalogue_id: 1, title: 'Strength Builder 2.0', duration_s: 2580, effort: 6 });
    const b = R.logSession({ date: '2027-01-06', catalogue_id: 1, title: 'Strength Builder 2.0', duration_s: 2580, effort: 7 });
    expect(b).toBe(a);
    expect(R.sessionsOn('2027-01-06')).toHaveLength(1);
  });
  it('ignores a timer under 60 seconds and treats a heart rate of 0 as missing', () => {
    const id = R.logSession({ date: '2027-01-06', catalogue_id: 1, title: 'Strength Builder 2.0', duration_s: 40, effort: 5 });
    expect(R.session(id)!.duration_s).toBeNull();
    R.updateSession(id, { avg_hr: 0, calories: 300, duration_s: 2400 });
    expect(R.stats().get(1)!.avg_hr).toBeNull();
    expect(R.stats().get(1)!.kcal_min).toBeCloseTo(7.5);
  });
});

describe('swaps and safety', () => {
  const none = { injuries: [], cuffsOn: false };
  it('offers an easier and a shorter swap that respect the rules', () => {
    const x = R.byTitle('Diamond Cutter 2.0')!;
    const { easier, shorter } = swaps(R.workouts(), x, none, 0);
    expect(easier!.level).toBeLessThan(4);
    expect(shorter!.minutes).toBeLessThan(57);
    expect([easier!.level, shorter!.level]).not.toContain(5);
  });
  it('never offers a workout on the avoid list, or one focused on an injured area', () => {
    const lib = R.workouts();
    R.setFlag(R.byTitle('Fat Burner 2.0')!.id, 'avoid', 1);
    const r = { injuries: ['shoulders'], cuffsOn: false };
    for (const x of R.workouts()) {
      const { easier, shorter } = swaps(R.workouts(), x, r, 5);
      for (const y of [easier, shorter]) if (y) { expect(y.avoid).toBe(0); expect(hitsArea(y, 'shoulders'), `${x.title} -> ${y.title}`).toBe(false); }
    }
    expect(lib.length).toBe(46);
    expect(underTwenty(R.workouts(), r, 0).every(w => allowed(w, r))).toBe(true);
  });
  it('keeps cuff workouts off until they are switched on, and level 5 out of the first four weeks', () => {
    const cuffs = R.workouts().filter(needsCuffs).map(w => w.title);
    expect(cuffs).toEqual(['PowerCuffs - Chest & Back 01']);
    expect(allowed(R.byTitle(cuffs[0])!, none)).toBe(false);
    expect(allowed(R.byTitle(cuffs[0])!, { injuries: [], cuffsOn: true })).toBe(true);
    expect(underTwenty(R.workouts(), none, 0).map(w => w.title)).not.toContain('Quick HIIT w Josh');
    expect(underTwenty(R.workouts(), none, 6).map(w => w.title)).toContain('Quick HIIT w Josh');
    expect(underTwenty(R.workouts(), none, 0).every(w => w.minutes < 20)).toBe(true);
  });
  it('says so when no easier option exists', () => {
    const { easier } = swaps(R.workouts(), R.byTitle('Steady Stance w Haydn')!, none, 0);
    expect(easier).toBeUndefined();
    expect(alternatives(R.workouts(), R.byTitle('Diamond Cutter 2.0')!, none).harder!.title).toBe('Terrible 10s');
  });
  it('warns about limits when days are moved', () => {
    expect(weekWarnings(['weights', 'easy', 'hard', 'hard', 'weights', 'medium', 'easy'])).toEqual(['Hard days back to back: Wed and Thu.']);
    expect(weekWarnings(['hard', 'medium', 'hard', 'medium', 'hard', 'easy', 'medium']).join(' ')).toMatch(/3 hard days.*Only 1 easy day/);
    expect(weekWarnings(['weights', 'easy', 'medium', 'medium', 'weights', 'medium', 'hard'], 'none', 'hard')).toEqual(['Hard days back to back: Sun and next Monday.', 'Only 1 easy day this week. The plan asks for two.']);
  });
});

describe('streaks', () => {
  it('counts easy days in full and takes earlier days on trust', () => {
    const done = new Set(['2027-01-05', '2027-01-06']);
    expect(streak('2027-01-06', done, '2026-12-01', '2027-01-05')).toBe(37); // 1 December to 6 January
    expect(streak('2027-01-07', done, null, '2027-01-05')).toBe(2);          // today not done yet: still showing
    expect(streak('2027-01-08', done, null, '2027-01-05')).toBe(0);
  });
  it('counts good weeks at 28 out of 35', () => {
    const scores: Record<string, number> = { '2027-01-04': 30, '2027-01-11': 27, '2027-01-18': 28 };
    expect(goodWeeks(m => scores[m] ?? 0, '2027-01-04', '2027-01-20')).toBe(2);
  });
});

describe('weights', () => {
  const row = EXERCISES['One-arm row'];
  it('gives next steps in order: reps, slower lowering, a pause, then heavier weight', () => {
    expect(advice(row, [], [])).toMatch(/First session/);
    expect(advice(row, [[set(12), set(11)]], [])).toBe('Add a rep where you can. Last time: 12, 11.');
    expect(advice(row, [[set(20), set(20)]], [])).toMatch(/slow the lowering to 3 seconds/);
    expect(advice(row, [[set(20, { lowering_s: 4 })]], [])).toMatch(/2-second pause/);
    expect(advice(row, [[set(21, { lowering_s: 4, pause_s: 2 })]], [])).toMatch(/towards 25/);
  });
  it('suggests heavier weights only after 25 clean reps in two sessions running', () => {
    const top = [set(25, { lowering_s: 4, pause_s: 2 })];
    expect(advice(row, [top], [])).not.toMatch(/worth buying/);
    expect(advice(row, [top, [set(24, { lowering_s: 4, pause_s: 2 })]], [])).not.toMatch(/worth buying/);
    expect(advice(row, [top, top], [])).toMatch(/worth buying/);
    expect(advice(row, [[set(25, { reps_left: 0 })], top], [])).not.toMatch(/worth buying/);
  });
  it('holds progress for an area with pain above 3', () => {
    expect(advice(row, [[set(12)]], ['back'])).toMatch(/Hold.*pain in your back/);
  });
  it('asks for two sets in the first two weeks', () => {
    expect(ROUTINES.A.items.map(i => targetSets(i, 0))).toEqual([2, 2, 2, 2]);
    expect(ROUTINES.A.items.map(i => targetSets(i, 14))).toEqual([3, 3, 3, 2]);
  });
  it('pre-fills from the last session and numbers sets', () => {
    R.addSet({ date: '2027-01-04', routine: 'A', exercise: 'One-arm row', weight_kg: 10, reps: 12, lowering_s: 2, pause_s: 0, reps_left: 2 });
    R.addSet({ date: '2027-01-04', routine: 'A', exercise: 'One-arm row', weight_kg: 10, reps: 11, lowering_s: 2, pause_s: 0, reps_left: 1 });
    const h = R.liftHistory('One-arm row', '2027-01-08');
    expect(h[0].map(x => [x.set_no, x.reps])).toEqual([[1, 12], [2, 11]]);
    expect(R.doneDates().has('2027-01-04')).toBe(true);
  });
});

describe('backup and export', () => {
  const fill = () => {
    R.logSession({ date: '2027-01-06', catalogue_id: 1, title: 'Strength Builder 2.0', effort: 6 });
    R.addSet({ date: '2027-01-04', routine: 'A', exercise: 'One-arm row', weight_kg: 10, reps: 12, lowering_s: 2, pause_s: 0, reps_left: 2 });
    R.saveBody({ date: '2027-01-04', weight_kg: 90.5, waist_cm: 100 });
    R.setMeta('injuries', ['knees']);
  };
  it('restores an encrypted backup into a clean install', async () => {
    fill();
    const salt = newSalt(), key = await deriveKey('correct horse', salt);
    const file = await encrypt(exportBytes(), key, salt);
    expect(new TextDecoder().decode(file)).not.toContain('Strength Builder');

    const clean = mem(); await openDb(clean); R.clearCache();             // a fresh, empty app
    expect(all('SELECT * FROM session')).toHaveLength(0);
    const bytes = await decrypt(file, 'correct horse');
    expect(validate(bytes)).toBeNull();
    replaceWith(bytes); R.clearCache();
    expect(R.sessionsOn('2027-01-06')[0].effort).toBe(6);
    expect(R.setsOn('2027-01-04', 'A')).toHaveLength(1);
    expect(R.bodies()[0].weight_kg).toBe(90.5);
    expect(R.meta('injuries', [])).toEqual(['knees']);
    expect(R.workouts()).toHaveLength(46);
    expect(clean.bytes).not.toBeNull();                                    // and it was written to storage
  }, 30000);
  it('refuses a wrong passphrase and files that are not backups', async () => {
    const salt = newSalt(), file = await encrypt(exportBytes(), await deriveKey('right', salt), salt);
    await expect(decrypt(file, 'wrong')).rejects.toThrow(/Wrong passphrase/);
    await expect(decrypt(new Uint8Array(100), 'x')).rejects.toThrow(/not a Mat Coach backup/);
    expect(validate(new TextEncoder().encode('hello there, not a database'))).toMatch(/not a Mat Coach backup/);
  }, 30000);
  it('exports everything as JSON and as a zip of CSV files', () => {
    fill();
    R.updateSession(1, { note: 'Felt "strong", but\ntight hips' });
    const j = JSON.parse(exportJson());
    expect(j.tables.session[0].title).toBe('Strength Builder 2.0');
    expect(j.tables.workout_catalogue).toHaveLength(46);
    expect(tableCsv('session')).toContain('"Felt ""strong"", but\ntight hips"');
    const dir = mkdtempSync(join(tmpdir(), 'mc-')), f = join(dir, 'x.zip');
    writeFileSync(f, exportCsvZip());
    const listing = execFileSync('unzip', ['-t', f]).toString();
    expect(listing).toMatch(/No errors detected/);
    expect(execFileSync('unzip', ['-p', f, 'body.csv']).toString()).toContain('2027-01-04,90.5,100');
  });
  it('survives closing and reopening the app', async () => {
    fill();
    await openDb(s); R.clearCache();
    expect(R.sessionsOn('2027-01-06')).toHaveLength(1);
  });
});
