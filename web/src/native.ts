// The bridge to the Android shell. In a plain browser (development and tests) each call has a fallback.
import type { Store } from './db';

const N = (): any => (globalThis as any).MatCoach;
export const isNative = () => !!N();

export function toB64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
export function fromB64(s: string): Uint8Array {
  const bin = atob(s), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const store: Store = {
  load() { const s = N() ? N().loadDb() : localStorage.getItem('matcoach.db'); return s ? fromB64(s) : null; },
  save(b) {
    const s = toB64(b);
    try { if (N()) return !!N().saveDb(s); localStorage.setItem('matcoach.db', s); return true; } catch { return false; }
  },
};
export const prefGet = (k: string): string | null => N() ? (N().prefGet(k) || null) : localStorage.getItem('matcoach.' + k);
export const prefSet = (k: string, v: string) => { N() ? N().prefSet(k, v) : localStorage.setItem('matcoach.' + k, v); };

// Native calls that need another screen (a file picker, a permission prompt) answer later through __matcoachCb.
let seq = 0;
const waiting = new Map<number, (r: { ok: boolean; data: string }) => void>();
(globalThis as any).__matcoachCb = (id: number, ok: boolean, data: string) => { waiting.get(id)?.({ ok, data }); waiting.delete(id); };
const call = (method: string, ...args: string[]) => new Promise<{ ok: boolean; data: string }>(res => {
  const id = ++seq; waiting.set(id, res); N()[method](id, ...args);
});

export async function saveFile(name: string, mime: string, bytes: Uint8Array): Promise<boolean> {
  if (N()) return (await call('saveFile', name, mime, toB64(bytes))).ok;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime })); a.download = name; a.click();
  return true;
}
export async function pickFile(): Promise<Uint8Array | null> {
  if (N()) { const r = await call('pickFile'); return r.ok ? fromB64(r.data) : null; }
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.id = 'filepick'; i.hidden = true; document.body.append(i);
    i.onchange = async () => { const f = i.files?.[0]; i.remove(); res(f ? new Uint8Array(await f.arrayBuffer()) : null); };
    i.click();
  });
}
/** Ask the user for a folder that backups are written to. Resolves to its name, or null. */
export const pickBackupFolder = async (): Promise<string | null> => {
  if (!N()) return null;
  const r = await call('pickBackupFolder'); return r.ok ? r.data : null;
};
/** Write a backup into the chosen folder, keeping the newest `keep` files. Returns an error, or null. */
export const writeBackup = (name: string, bytes: Uint8Array, keep: number): string | null => {
  if (!N()) return 'Folder backups only work in the Android app.';
  const r = N().writeBackup(name, toB64(bytes), keep); return r === 'ok' ? null : r;
};
export const openDdpy = (): boolean => !!N()?.openDdpy();
export async function copy(text: string): Promise<boolean> {
  try { if (N()) { N().copy(text); return true; } await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
export const vibrate = (ms: number) => { try { N() ? N().vibrate(ms) : navigator.vibrate?.(ms); } catch { /* not supported */ } };
export const healthCheck = async (): Promise<{ ok: boolean; data: string }> => N() ? call('healthCheck') : { ok: false, data: 'Health Connect only works in the Android app.' };
export const appVersion = (): string => N()?.version?.() ?? 'browser';

/** Opens the first installed app whose name contains `q`. */
export const openApp = (q: string): boolean => !!N()?.openApp?.(q);
/** Reads the last 14 days of sleep, food and steps from Health Connect. With `prompt`, asks for permission if needed. */
export const healthSync = async (prompt: boolean): Promise<{ ok: boolean; data: string }> =>
  N()?.healthSync ? call('healthSync', prompt ? '1' : '0') : { ok: false, data: 'Health Connect only works in the Android app.' };

// Events pushed from the Android side (heart rate, Bluetooth state).
type Listener = (data: string) => void;
const listeners: Record<string, Listener[]> = {};
export const on = (type: string, f: Listener) => { (listeners[type] ??= []).push(f); };
(globalThis as any).__matcoachEv = (type: string, data: string) => { listeners[type]?.forEach(f => f(data)); };
export const hrSupported = () => !!N()?.hrScan;
export const hrScan = () => { N()?.hrScan(); };
export const hrConnect = (address: string) => { N()?.hrConnect(address); };
export const hrStop = () => { N()?.hrStop(); };
export const hrRelay = (onOff: boolean) => { N()?.hrRelay(onOff); };
