// Encrypted backups, and plain exports of everything as JSON and CSV.
import { all, exportBytes } from './db';
import { TABLES } from './schema';

const MAGIC = new TextEncoder().encode('MATCOACH1');
const ITERATIONS = 600_000;
const subtle = () => globalThis.crypto.subtle;

/** Stretch a passphrase into a 256-bit key. Slow on purpose. */
export async function deriveKey(pass: string, salt: Uint8Array): Promise<Uint8Array> {
  const base = await subtle().importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: ITERATIONS }, base, 256));
}
export const newSalt = () => globalThis.crypto.getRandomValues(new Uint8Array(16));
const aes = (key: Uint8Array, use: KeyUsage) => subtle().importKey('raw', key as BufferSource, 'AES-GCM', false, [use]);

/** File layout: "MATCOACH1", 16-byte salt, 12-byte nonce, then AES-256-GCM ciphertext. */
export async function encrypt(data: Uint8Array, key: Uint8Array, salt: Uint8Array): Promise<Uint8Array> {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, await aes(key, 'encrypt'), data as BufferSource));
  const out = new Uint8Array(MAGIC.length + 28 + ct.length);
  out.set(MAGIC); out.set(salt, MAGIC.length); out.set(iv, MAGIC.length + 16); out.set(ct, MAGIC.length + 28);
  return out;
}
export async function decrypt(file: Uint8Array, pass: string): Promise<Uint8Array> {
  const m = MAGIC.length;
  if (file.length < m + 28 || MAGIC.some((b, i) => file[i] !== b)) throw new Error('That file is not a Mat Coach backup.');
  const key = await deriveKey(pass, file.slice(m, m + 16));
  try {
    return new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: file.slice(m + 16, m + 28) }, await aes(key, 'decrypt'), file.slice(m + 28)));
  } catch { throw new Error('Wrong passphrase, or the backup file is damaged.'); }
}
export const backupNow = (key: Uint8Array, salt: Uint8Array) => encrypt(exportBytes(), key, salt);

export function exportJson(): string {
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) out[t] = all(`SELECT * FROM ${t}`);
  return JSON.stringify({ app: 'Mat Coach', exported_at: new Date().toISOString(), tables: out }, null, 1);
}
const cell = (v: unknown) => v === null || v === undefined ? '' : /[",\n\r]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v);
export function tableCsv(t: string): string {
  const rows = all<Record<string, unknown>>(`SELECT * FROM ${t}`);
  const cols = all<{ name: string }>(`PRAGMA table_info(${t})`).map(c => c.name);
  return [cols.join(','), ...rows.map(r => cols.map(c => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}
/** One CSV per table, in a zip. */
export const exportCsvZip = () => zip(TABLES.map(t => ({ name: `${t}.csv`, data: new TextEncoder().encode(tableCsv(t)) })));

// ---- a minimal zip writer (stored, not compressed) ----
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b: Uint8Array) => { let c = ~0; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
export function zip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const parts: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  const header = (sig: number, f: { name: Uint8Array; data: Uint8Array; crc: number }, extra: number[]) => {
    const h = new DataView(new ArrayBuffer(extra.length ? 46 : 30));
    let p = 0; const u16 = (v: number) => { h.setUint16(p, v, true); p += 2; }, u32 = (v: number) => { h.setUint32(p, v, true); p += 4; };
    u32(sig); if (extra.length) u16(20); u16(20); u16(0x800); u16(0); u16(0); u16(0x21); u32(f.crc); u32(f.data.length); u32(f.data.length); u16(f.name.length); u16(0);
    if (extra.length) { u16(0); u16(0); u16(0); u32(0); u32(extra[0]); }
    return new Uint8Array(h.buffer);
  };
  for (const file of files) {
    const f = { name: new TextEncoder().encode(file.name), data: file.data, crc: crc32(file.data) };
    const local = header(0x04034b50, f, []);
    central.push(header(0x02014b50, f, [offset]), f.name);
    parts.push(local, f.name, f.data); offset += local.length + f.name.length + f.data.length;
  }
  const size = central.reduce((a, c) => a + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
  const all = [...parts, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((a, c) => a + c.length, 0));
  let p = 0; for (const c of all) { out.set(c, p); p += c.length; }
  return out;
}
