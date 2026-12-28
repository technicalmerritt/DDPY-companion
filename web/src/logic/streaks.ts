import { addDays, monday } from '../dates';
/**
 * Days in a row ending today (or yesterday, if today is not done yet).
 * Days from `claimedFrom` up to the day before `firstUse` count on the user's word.
 */
export function streak(today: string, done: Set<string>, claimedFrom: string | null, firstUse: string): number {
  const ok = (d: string) => done.has(d) || (claimedFrom !== null && d >= claimedFrom && d < firstUse);
  let d = ok(today) ? today : addDays(today, -1), n = 0;
  while (ok(d)) { n++; d = addDays(d, -1); }
  return n;
}
export const GOOD_WEEK = 28;
/** Completed weeks (Monday to Sunday) scoring 28 or more out of 35. */
export function goodWeeks(scoreOf: (monday: string) => number, from: string, today: string): number {
  let n = 0;
  for (let m = monday(from); addDays(m, 6) < today; m = addDays(m, 7)) if (scoreOf(m) >= GOOD_WEEK) n++;
  return n + (scoreOf(monday(today)) >= GOOD_WEEK ? 1 : 0);
}
