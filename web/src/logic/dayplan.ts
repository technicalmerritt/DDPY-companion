// Builds a timed plan for one day from wake time, working hours and the planned session.
// General sports-nutrition timing only: no fasting, no medical advice.
import { tonight, toMin, hm, type Prefs } from './sleep';

export interface DayPrefs extends Prefs {
  workStart: string; workEnd: string; travel: number;
  train: 'before' | 'after';
  workDays: number[]; // Monday = 0
}
export type Kind = 'wake' | 'food' | 'snack' | 'work' | 'train' | 'walk' | 'caffeine' | 'wind' | 'sleep';
export interface Step { at: number; end?: number; kind: Kind; title: string; text: string; }
export interface DayPlan { steps: Step[]; warnings: string[]; wakeNeeded: string | null; }

const round5 = (n: number) => Math.round(n / 5) * 5;
const GET_READY = 45, SNACK_LEAD = 75, EAT_AFTER = 30;

/**
 * `minutes` is the planned training time (0 on a day with nothing planned), `dow` is Monday = 0.
 * Protein is split across three meals and the snack.
 */
export function dayPlan(p: DayPrefs, dow: number, minutes: number, session: string, protein: number): DayPlan {
  const t = tonight(p), wake = toMin(p.wake), working = p.workDays.includes(dow);
  const ws = toMin(p.workStart), we = toMin(p.workEnd);
  let lights = t.lightsMin; if (lights < wake) lights += 1440;        // lights-out after midnight
  const wind = lights - p.wind, caffeine = lights - 480;
  const meal = round5(protein * 0.28), snackP = Math.max(10, round5(protein - meal * 3));
  const steps: Step[] = [], warnings: string[] = [];
  const add = (at: number, kind: Kind, title: string, text: string, end?: number) => steps.push({ at, kind, title, text, end });
  const span = minutes + 5;                                            // a little setting-up time
  let wakeNeeded: string | null = null;
  add(wake, 'wake', 'Up', 'A glass of water and some daylight as early as you can: both help you feel awake and sleep better tonight.');

  let breakfast: number, lunch: number, dinner: number, train = -1, snack = -1, snackText = '';
  if (!working) {
    breakfast = wake + 45; lunch = Math.max(13 * 60, breakfast + 240); dinner = 18 * 60 + 30;
    if (minutes) train = breakfast + 90;
    snack = 16 * 60; snackText = `Around ${snackP} g of protein to keep the day's total moving, such as yoghurt or a shake.`;
  } else if (p.train === 'before' && minutes) {
    const leave = ws - p.travel;
    train = leave - GET_READY - 20 - span;                             // 20 minutes for breakfast before getting ready
    if (train < wake + 25) { wakeNeeded = hm(train - 25 + 0); warnings.push(`To fit ${session} in before work you would need to be up by ${wakeNeeded}, which means lights out by ${hm(train - 25 - p.hours * 60 - 15)} the night before. On long days, after work may suit better.`); train = wake + 25; }
    snack = train - 20; snackText = 'Something small and quick to digest so you are not training on empty: a banana, or toast with honey.';
    breakfast = train + span + 10; lunch = Math.min(Math.max(ws + 240, 12 * 60 + 30), we - 150); dinner = we + p.travel + 60;
    add(15 * 60 + 30, 'snack', 'Afternoon snack', `Around ${snackP} g of protein, such as yoghurt or a shake.`);
  } else {
    breakfast = wake + 45; lunch = Math.min(Math.max(ws + 210, 12 * 60 + 30), we - 180);
    if (minutes) {
      train = we + p.travel + 20;
      snack = train - SNACK_LEAD; snackText = `Carbohydrate with a little protein (about ${snackP} g) so you have energy when you start: a banana and yoghurt, or a sandwich half. Have it in the shop before you close.`;
      dinner = train + span + EAT_AFTER;
    } else { dinner = we + p.travel + 60; snack = 15 * 60 + 30; snackText = `Around ${snackP} g of protein, such as yoghurt or a shake.`; }
  }
  add(breakfast, 'food', 'Breakfast', `Aim for about ${meal} g of protein${train > 0 && train < breakfast ? ', with carbohydrate to refuel after training' : ''}.`);
  if (working) add(ws, 'work', 'Shop opens', `Leave by ${hm(ws - p.travel)}.`, we);
  add(lunch, 'food', 'Lunch', `About ${meal} g of protein with a proper portion of carbohydrate${working && p.train === 'after' && minutes ? ': this is the meal that fuels tonight\'s session' : ''}.`);
  if (snack > 0) add(snack, 'snack', train > snack ? 'Pre-workout snack' : 'Afternoon snack', snackText);
  if (train > 0) add(train, 'train', session, `${minutes} minutes. Sip water through it.`, train + span);
  add(dinner, 'food', 'Dinner', `About ${meal} g of protein${train > 0 && dinner > train ? '. Eating within an hour or so of finishing helps you recover' : ''}.`);
  const walkAt = dinner + 40;
  if (walkAt + 20 <= wind) add(walkAt, 'walk', '20-minute walk', 'An easy walk after eating. It counts towards your five.', walkAt + 20);
  else add(working ? lunch + 25 : lunch + 40, 'walk', '20-minute walk', 'The evening is tight today, so walk after lunch.', (working ? lunch + 25 : lunch + 40) + 20);
  add(caffeine, 'caffeine', 'Last caffeine', 'Tea, coffee and energy drinks after this can still be in your system at bedtime.');
  add(wind, 'wind', 'Wind down', 'Dim the lights, put the phone on charge away from the bed, and have tomorrow\'s session picked.');
  add(lights, 'sleep', 'Lights out', `Up at ${p.wake} gives you ${p.hours} hours.`);

  if (train > 0 && train + span > wind) warnings.push(`${session} would finish after your wind-down starts at ${hm(wind)}. A shorter option, or training earlier, protects your sleep.`);
  else if (dinner + 30 > wind) warnings.push(`Dinner lands close to bedtime today. Keep it lighter, and have the bigger meal at lunch.`);
  steps.sort((a, b) => a.at - b.at);
  return { steps, warnings, wakeNeeded };
}
