import { DAYS } from '../dates';
export type DayLoad = 'hard' | 'medium' | 'easy' | 'weights' | 'none';
/**
 * The plan's hard limits, checked for one week (Monday first).
 * `before` and `after` are the loads of the neighbouring Sunday and Monday.
 */
export function weekWarnings(week: DayLoad[], before: DayLoad = 'none', after: DayLoad = 'none', peak = false): string[] {
  const out: string[] = [];
  const seq = [before, ...week, after];
  for (let i = 0; i < seq.length - 1; i++) {
    if (seq[i] === 'hard' && seq[i + 1] === 'hard') {
      const a = i === 0 ? 'last Sunday' : DAYS[i - 1], b = i === 7 ? 'next Monday' : DAYS[i];
      out.push(`Hard days back to back: ${a} and ${b}.`);
    }
  }
  const hard = week.filter(x => x === 'hard').length, easy = week.filter(x => x === 'easy').length;
  if (hard > (peak ? 3 : 2)) out.push(`${hard} hard days this week. The limit is ${peak ? 'three in the peak phase' : 'two'}.`);
  else if (hard === 3) out.push('Three hard days this week. Only do the third if recovery is good.');
  if (easy < 2) out.push(`Only ${easy} easy day${easy === 1 ? '' : 's'} this week. The plan asks for two.`);
  return out;
}
