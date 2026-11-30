// QA: texto de <main> ya hidratado, Develop contra la PR; y enlaces dentro de un texto.
import { createRequire } from 'node:module';
import { join } from 'node:path';
const inst = createRequire(join(process.env.HERRAMIENTAS, 'package.json'));
const puppeteer = inst('puppeteer-core');
const [antes, ahora] = process.argv.slice(2);
const nav = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome' });
const nueva = nav.newPage.bind(nav);
nav.newPage = async () => {
  const p = await nueva();
  await p.setRequestInterception(true);
  p.on('request', (q) => (new URL(q.url()).hostname === 'localhost' ? q.continue() : q.abort()));
  return p;
};
const rutas = ['/', '/acceso', '/conocenos', '/contacto', '/documentos', '/eventos', '/eventos/joti-2026', '/legal/accesibilidad', '/legal/aviso-legal', '/legal/cookies', '/legal/privacidad', '/preinscripcion', '/ramas'];
async function leer(base, ruta) {
  const p = await nav.newPage();
  const errores = [];
  p.on('pageerror', (x) => errores.push(x.message));
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && !m.text().includes('ERR_FAILED') && errores.push(m.text()));
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await p.goto(base + ruta, { waitUntil: 'networkidle0' });
  await new Promise((r) => setTimeout(r, 500));
  const texto = await p.evaluate(() => [document.title, ...document.querySelector('main').innerText.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)]);
  await p.close();
  return { texto, errores };
}
for (const r of rutas) {
  const a = await leer(antes, r), b = await leer(ahora, r);
  const menos = a.texto.filter((l) => !b.texto.includes(l)), mas = b.texto.filter((l) => !a.texto.includes(l));
  console.log(`${r}: ${a.texto.length} -> ${b.texto.length} líneas; ${menos.length || mas.length ? 'DISTINTO' : 'igual'}; errores PR: ${b.errores.join(' | ') || 'ninguno'}`);
  for (const l of menos.slice(0, 8)) console.log('  - ' + l);
  for (const l of mas.slice(0, 50)) console.log('  + ' + l);
}
for (const [ruta, sel] of [['/contacto', 'h1 + p a'], ['/legal/privacidad', 'main p a'], ['/preinscripcion', 'h1 + p a']]) {
  for (const [nombre, base] of [['Develop', antes], ['PR', ahora]]) {
    const p = await nav.newPage();
    await p.goto(base + ruta, { waitUntil: 'networkidle0' });
    if (!(await p.$(sel))) { console.log(`${nombre} ${ruta}: sin enlace ${sel}`); await p.close(); continue; }
    await p.evaluate(() => (window.__marca = 1));
    await p.focus(sel); await p.keyboard.press('Enter');
    await new Promise((r) => setTimeout(r, 1500));
    console.log(`${nombre} ${ruta} Intro en enlace -> ${new URL(p.url()).pathname}; sin recarga: ${await p.evaluate(() => window.__marca === 1)}; h1: ${await p.$eval('main h1', (e) => e.textContent.trim())}`);
    await p.close();
  }
}
await nav.close();
