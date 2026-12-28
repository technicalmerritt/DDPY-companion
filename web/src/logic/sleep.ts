// Sleep coaching rules. Plain arithmetic on bed and wake times: no AI, and no medical advice.
export interface Prefs { wake: string; hours: number; wind: number; }
export interface Night {
  date: string; bed: string | null; wake: string | null; minutes: number | null;
  deep_min: number | null; rem_min: number | null; awake_min: number | null; source: string;
}
const DAY = 1440, FALL_ASLEEP = 15, CAFFEINE_GAP = 8 * 60, GRACE = 30;
const mod = (n: number) => ((n % DAY) + DAY) % DAY;
export const toMin = (hm: string) => { const [h, m] = hm.split(':').map(Number); return h * 60 + m; };
export const hm = (min: number) => { const x = mod(Math.round(min)); return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`; };
export const dur = (min: number) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;

/** Tonight's times, worked back from when you need to be up. */
export function tonight(p: Prefs) {
  const lights = mod(toMin(p.wake) - p.hours * 60 - FALL_ASLEEP);
  return { caffeine: hm(lights - CAFFEINE_GAP), wind: hm(lights - p.wind), lights: hm(lights), wake: p.wake, lightsMin: lights };
}
/** Minutes after midday on `day` that a bed time falls. Midday is the pivot so bed times after midnight still sort late. */
export const bedRel = (day: string, bedIso: string) => (new Date(bedIso).getTime() - new Date(`${day}T12:00`).getTime()) / 60000;
/** In bed no more than half an hour after lights-out counts as on time. */
export const onTime = (day: string, bedIso: string, p: Prefs) => {
  const r = bedRel(day, bedIso);
  return r >= 0 && r <= mod(tonight(p).lightsMin - 720) + GRACE;
};

export interface Summary { last: Night | null; count: number; avg: number | null; debt: number; spread: number | null; }
/** `nights` are the last seven, oldest first; `today` is this morning's date. */
export function summary(nights: Night[], today: string, p: Prefs): Summary {
  const slept = nights.filter(n => n.minutes);
  const beds = nights.filter(n => n.bed).map(n => bedRel(n.date, n.bed!) + DAY); // relative to the day before
  return {
    last: slept.find(n => n.date === today) ?? null,
    count: slept.length,
    avg: slept.length ? Math.round(slept.reduce((a, n) => a + n.minutes!, 0) / slept.length) : null,
    debt: slept.reduce((a, n) => a + Math.max(0, p.hours * 60 - n.minutes!), 0),
    spread: beds.length >= 4 ? Math.round(Math.max(...beds) - Math.min(...beds)) : null,
  };
}

export interface Advice { tone: 'good' | 'warn' | 'info'; title: string; text: string; easy: boolean; }
/** One piece of advice, the most useful first. `hardToday` says whether today's planned session is a hard one. */
export function advice(s: Summary, p: Prefs, hardToday: boolean): Advice {
  const goal = p.hours * 60, t = tonight(p);
  if (!s.count) return { tone: 'info', title: 'No sleep recorded yet', text: `Tap "I'm going to bed" tonight, or sync your watch in the morning. Aim for lights out by ${t.lights}.`, easy: false };
  if (s.last && s.last.minutes! < goal - 120)
    return { tone: 'warn', title: `Short night: ${dur(s.last.minutes!)}`, text: hardToday
      ? 'Your plan stays as it is, but today is a hard session. An easier option is ready if you want it, and it counts in full.'
      : `Today's session is fine to do as planned. Lights out by ${t.lights} tonight gets you back on track.`, easy: hardToday };
  if (s.count >= 3 && s.avg! < goal - 45)
    return { tone: 'warn', title: `Averaging ${dur(s.avg!)} a night`, text: `That is ${dur(goal - s.avg!)} under what you asked for. The easiest fix is the front end: start winding down at ${t.wind} tonight.`, easy: false };
  if (s.spread !== null && s.spread > 90)
    return { tone: 'info', title: 'Your bedtime moves around a lot', text: `It has varied by ${dur(s.spread)} this week. A steady bedtime usually helps more than a longer lie-in. Tonight: lights out by ${t.lights}.`, easy: false };
  if (s.last && s.last.minutes! >= goal - 30)
    return { tone: 'good', title: `Good night: ${dur(s.last.minutes!)}`, text: `You are recovered for today. Same again tonight: lights out by ${t.lights}.`, easy: false };
  return { tone: 'good', title: s.avg ? `Averaging ${dur(s.avg)} a night` : 'On track', text: `Close to your ${p.hours} hours. Lights out by ${t.lights} tonight keeps it there.`, easy: false };
}
