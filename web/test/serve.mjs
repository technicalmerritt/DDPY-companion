// A tiny static server for web/dist, used by the browser tests.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
export function serve(dir, port = 0) {
  return new Promise(res => {
    const s = createServer(async (rq, rs) => {
      const p = normalize(decodeURIComponent(new URL(rq.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
      try { const b = await readFile(join(dir, p === '/' || p === '\\' ? 'index.html' : p)); rs.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'text/html' }); rs.end(b); }
      catch { rs.writeHead(404); rs.end(); }
    }).listen(port, '127.0.0.1', () => res({ url: `http://127.0.0.1:${s.address().port}`, close: () => s.close() }));
  });
}
