// SQLite (sql.js) held in memory and written to durable storage after every change.
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';
import { MIGRATIONS } from './schema';

export interface Store { load(): Uint8Array | null; save(bytes: Uint8Array): boolean; }

let SQL: SqlJsStatic;
let db: Database;
let store: Store;
let dirty = false;
let depth = 0;
export let saveFailed = false;
const listeners: (() => void)[] = [];
/** Called after each successful write to storage (used to trigger backups). */
export const onSaved = (f: () => void) => { listeners.push(f); };

export async function openDb(s: Store, wasmUrl?: string): Promise<{ created: boolean }> {
  SQL ??= await initSqlJs(wasmUrl ? { locateFile: () => wasmUrl } : undefined);
  store = s;
  const bytes = s.load();
  db = bytes ? new SQL.Database(bytes) : new SQL.Database();
  migrate();
  return { created: !bytes };
}

function migrate() {
  const v = db.exec('PRAGMA user_version')[0].values[0][0] as number;
  if (v > MIGRATIONS.length) throw new Error('This data was saved by a newer version of the app.');
  for (let i = v; i < MIGRATIONS.length; i++) {
    db.exec('BEGIN'); db.exec(MIGRATIONS[i]); db.exec(`PRAGMA user_version=${i + 1}`); db.exec('COMMIT');
    dirty = true;
  }
  flush();
}

export function all<T = any>(sql: string, params: any[] = []): T[] {
  const st = db.prepare(sql); st.bind(params);
  const out: T[] = [];
  while (st.step()) out.push(st.getAsObject() as T);
  st.free();
  return out;
}
export const one = <T = any>(sql: string, params: any[] = []): T | undefined => all<T>(sql, params)[0];

export function run(sql: string, params: any[] = []) {
  db.run(sql, params); dirty = true;
  if (!depth) flush();
}
export const lastId = () => db.exec('SELECT last_insert_rowid()')[0].values[0][0] as number;

/** Group several writes so they are saved together, or not at all. */
export function tx<T>(fn: () => T): T {
  depth++;
  if (depth === 1) db.exec('BEGIN');
  try {
    const r = fn();
    if (depth === 1) db.exec('COMMIT');
    return r;
  } catch (e) {
    if (depth === 1) db.exec('ROLLBACK');
    throw e;
  } finally {
    depth--;
    if (!depth) flush();
  }
}

export function flush() {
  if (!dirty) return;
  saveFailed = !store.save(db.export());
  if (!saveFailed) { dirty = false; listeners.forEach(f => f()); }
}
export const exportBytes = () => db.export();

/** Checks that bytes are a Mat Coach database, without touching the open one. */
export function validate(bytes: Uint8Array): string | null {
  const head = new TextDecoder().decode(bytes.slice(0, 15));
  if (head !== 'SQLite format 3') return 'That file is not a Mat Coach backup.';
  let t: Database | undefined;
  try {
    t = new SQL.Database(bytes);
    const v = t.exec('PRAGMA user_version')[0].values[0][0] as number;
    if (v > MIGRATIONS.length) return 'That backup was made by a newer version of the app.';
    t.exec('SELECT count(*) FROM workout_catalogue; SELECT count(*) FROM session');
    return null;
  } catch { return 'That backup is damaged or not from Mat Coach.'; } finally { t?.close(); }
}
/** Replace everything with a restored database. */
export function replaceWith(bytes: Uint8Array) {
  db.close();
  db = new SQL.Database(bytes);
  migrate();
  dirty = true; flush();
}
