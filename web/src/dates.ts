// All dates are local calendar days stored as YYYY-MM-DD.
const pad = (n: number) => String(n).padStart(2, '0');
let nowFn = () => new Date();
/** Tests and the ?today= dev switch can pin the clock. */
export const setNow = (f: () => Date) => { nowFn = f; };
export const now = () => nowFn();
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(now());
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };
export const diff = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / 864e5);
/** Monday = 0 … Sunday = 6. */
export const dow = (s: string) => (parse(s).getDay() + 6) % 7;
export const monday = (s: string) => addDays(s, -dow(s));
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const fmt = (s: string, o: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }) =>
  parse(s).toLocaleDateString('en-GB', o);
export const short = (s: string) => fmt(s, { day: 'numeric', month: 'short' });
