// Bundles the app into web/dist, which the Android project packs into the APK.
import { build } from 'esbuild';
import { cpSync, rmSync, mkdirSync, copyFileSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
await build({ entryPoints: ['src/main.ts'], bundle: true, format: 'iife', target: 'chrome100', outfile: 'dist/app.js', minify: process.argv.includes('--minify'), external: ['fs', 'path', 'crypto'], logLevel: 'warning' });
cpSync('static', 'dist', { recursive: true });
copyFileSync('node_modules/sql.js/dist/sql-wasm.wasm', 'dist/sql-wasm.wasm');
console.log('built web/dist');
