// First-run data: the workout library and the hand-entered 90-day plan.
import rows from './data/workouts.json';
import { run, tx, lastId, one } from './db';
import { clearCache, byTitle, setMeta } from './repo';
import { today, addDays } from './dates';
import { PLAN_START, PLAN_DAYS, PHASES, planDays } from './data/plan90';
import { ROUTINES } from './logic/weights';

export function seed() {
  tx(() => {
    for (const r of rows as any[]) {
      run('INSERT INTO workout_catalogue(title,minutes,level,load_type,main_goal,also_helps,body_focus,why_it_helps_me,equipment,basis) VALUES(?,?,?,?,?,?,?,?,?,?)',
        [r.title, r.minutes, r.level, r.load_type, r.main_goal, r.also_helps, r.body_focus, r.why_it_helps_me, r.equipment, r.basis]);
    }
    clearCache();
    run('INSERT INTO plan(name,start_date,end_date,source) VALUES(?,?,?,?)', ['My 90 days', PLAN_START, addDays(PLAN_START, PLAN_DAYS - 1), 'manual']);
    const planId = lastId();
    for (const p of PHASES) run('INSERT INTO plan_phase(plan_id,name,start_date,end_date) VALUES(?,?,?,?)', [planId, p.name, addDays(PLAN_START, p.from), addDays(PLAN_START, p.to)]);
    for (const day of planDays()) {
      day.items.forEach((it, i) => {
        if (it.kind === 'weights') {
          run('INSERT INTO plan_slot(plan_id,date,position,kind,routine,reason,note) VALUES(?,?,?,?,?,?,?)',
            [planId, day.date, i, 'weights', it.routine, ROUTINES[it.routine!].why, it.note ?? null]);
        } else {
          const w = byTitle(it.title!);
          if (!w) throw new Error(`Plan names a workout that is not in the library: ${it.title}`);
          run('INSERT INTO plan_slot(plan_id,date,position,kind,catalogue_id,reason,alt_catalogue_id,note) VALUES(?,?,?,?,?,?,?,?)',
            [planId, day.date, i, 'ddpy', w.id, w.why_it_helps_me + '.', it.alt ? byTitle(it.alt)!.id : null, it.note ?? null]);
        }
      });
    }
    setMeta('first_use', today());
  });
}
export const isSeeded = () => !!one('SELECT 1 FROM workout_catalogue LIMIT 1');
