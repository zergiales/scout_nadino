// Sondas de QA: qué deja cargar de verdad la CSP del backoffice.
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(join(process.env.HERRAMIENTAS, 'package.json'));
const puppeteer = require('puppeteer-core');
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--ignore-certificate-errors'] });
const p = await b.newPage();
const bloqueos = [];
await p.exposeFunction('anotar', (u) => bloqueos.push(u));
await p.evaluateOnNewDocument(() =>
  document.addEventListener('securitypolicyviolation', (e) => window.anotar(`${e.violatedDirective} ${e.blockedURI}`)));
await p.goto('https://localhost/backoffice/index.html', { waitUntil: 'networkidle2' });
const urls = [
  'https://unpkg.com/react@18.3.1/umd/react.production.min.js',
  'https://unpkg.com/@sveltia/cms@0.233.0/..%2F..%2Freact@18.3.1/umd/react.production.min.js',
  'https://unpkg.com/@sveltia/cms@0.233.0/%2e%2e%2f%2e%2e%2freact@18.3.1/umd/react.production.min.js',
  'https://unpkg.com/wasm-feature-detect@%5E1.2.11',
];
for (const url of urls) {
  const antes = bloqueos.length;
  const r = await p.evaluate((u) => new Promise((ok) => {
    const s = document.createElement('script');
    s.src = u; s.onload = () => ok(`CARGA React=${typeof window.React}`); s.onerror = () => ok('no carga');
    document.head.append(s); setTimeout(() => ok('sin respuesta'), 15000);
  }), url);
  await new Promise((ok) => setTimeout(ok, 500));
  console.log(`SONDA ${url} -> ${r} bloqueos=${JSON.stringify(bloqueos.slice(antes))}`);
}
const ev = await p.evaluate(() => new Promise((ok) => {
  const antes = [];
  setTimeout(() => { try { new Function('return 1')(); ok('eval PERMITIDO'); } catch (e) { ok('eval bloqueado'); } }, 100);
}));
console.log(`SONDA ${ev} (informativo)`);
await b.close();
for (const u of urls) {
  const r = await fetch(u, { redirect: 'manual' }).catch((e) => ({ status: e.message, headers: new Map() }));
  console.log(`HTTP ${r.status} location=${r.headers.get('location')} ${u}`);
}
