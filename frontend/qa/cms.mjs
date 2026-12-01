// QA: editar y guardar la colección «Páginas» con Sveltia en Chrome sin interfaz.
// La carpeta «local» es una copia del repositorio en el almacenamiento del navegador (OPFS).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readFileSync, readdirSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
const inst = createRequire(join(process.env.HERRAMIENTAS, 'package.json'));
const puppeteer = inst('puppeteer-core');
const base = process.argv[2];
mkdirSync('qa-capturas', { recursive: true });
const ficheros = { '.git/HEAD': 'ref: refs/heads/main\n', '.git/config': '[core]\n' };
const recorrer = (d) => {
  for (const n of readdirSync(join('..', d))) {
    const r = `${d}/${n}`;
    if (statSync(join('..', r)).isDirectory()) recorrer(r);
    else ficheros[r] = readFileSync(join('..', r), 'utf8');
  }
};
recorrer('frontend/src/content');
ficheros['frontend/public/backoffice/config.yml'] = readFileSync('public/backoffice/config.yml', 'utf8');
const nav = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome' });
const p = await nav.newPage();
await p.setViewport({ width: 1400, height: 1000 });
p.on('pageerror', (e) => console.log('excepción:', e.message));
p.on('console', (m) => m.type() === 'error' && console.log('consola:', m.text().slice(0, 300)));
await p.evaluateOnNewDocument(() => {
  window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('repo', { create: true });
});
const espera = (ms = 1500) => new Promise((r) => setTimeout(r, ms));
await p.goto(`${base}/backoffice/index.html`, { waitUntil: 'networkidle2' });
await p.evaluate(async (fs) => {
  const repo = await (await navigator.storage.getDirectory()).getDirectoryHandle('repo', { create: true });
  for (const [ruta, texto] of Object.entries(fs)) {
    const partes = ruta.split('/'); const nombre = partes.pop(); let d = repo;
    for (const x of partes) d = await d.getDirectoryHandle(x, { create: true });
    const w = await (await d.getFileHandle(nombre, { create: true })).createWritable();
    await w.write(texto); await w.close();
  }
}, ficheros);
const leer = (ruta) => p.evaluate(async (ruta) => {
  let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('repo');
  const partes = ruta.split('/'); const n = partes.pop();
  for (const x of partes) d = await d.getDirectoryHandle(x);
  return (await (await d.getFileHandle(n)).getFile()).text();
}, ruta);
const botones = () => p.$$eval('button,[role=button]', (b) => b.filter((e) => e.checkVisibility()).map((e) => `${(e.getAttribute('aria-label') || e.textContent).trim().replace(/\s+/g, ' ').slice(0, 40)}${e.disabled || e.getAttribute('aria-disabled') === 'true' ? ' (desactivado)' : ''}`).filter(Boolean));
const pulsar = async (re) => {
  for (const b of await p.$$('button,[role=button]')) {
    const t = await b.evaluate((e) => (e.checkVisibility() && !e.disabled && e.getAttribute('aria-disabled') !== 'true' ? (e.getAttribute('aria-label') || e.textContent).trim().replace(/\s+/g, ' ') : ''));
    if (re.test(t)) { await b.click(); return t; }
  }
  return null;
};
const texto = async () => (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, ' | ');
console.log('botones iniciales:', await botones());
console.log('entrar:', await pulsar(/local repository|repositorio local/i));
await espera(5000);
console.log('tras entrar:', (await texto()).slice(0, 600));
const paginasTodas = ['portada', 'conocenos', 'contacto', 'preinscripcion', 'joti-2026', 'aviso-legal', 'privacidad', 'cookies', 'accesibilidad'];
async function abrirEntrada(n) {
  await p.evaluate((n) => (location.hash = `#/collections/paginas`), n); await espera();
  await p.evaluate((n) => (location.hash = `#/collections/paginas/entries/${n}`), n); await espera(3000);
}
const campos = async () => {
  const todos = await p.$$('input:not([type]),input[type=text],input[type=url],textarea');
  const v = [];
  for (const c of todos) if (await c.evaluate((e) => e.checkVisibility() && !e.readOnly && !e.disabled && !/search|buscar/i.test(e.getAttribute('aria-label') || e.placeholder || ''))) v.push(c);
  return v;
};
// Campos vacíos y enlace mal escrito: ¿deja guardar?
async function intentar(nombre, n, elegir, valor) {
  const ruta = `frontend/src/content/paginas/${n}.md`;
  await p.goto(`${base}/backoffice/index.html#/collections/paginas`, { waitUntil: 'networkidle2' }); await espera(2000);
  await pulsar(/local repository|repositorio local/i); await espera(2000);
  await abrirEntrada(n);
  const antes = await leer(ruta);
  for (let i = 0; i < 6; i++) { const t = await pulsar(/^expand( all)?$/i); if (!t) break; await espera(500); }
  const c = await campos();
  console.log(`(${nombre}) valores: ${JSON.stringify(await Promise.all(c.map((x) => x.evaluate((e) => e.value.slice(0, 25)))))}`);
  console.log('(botones)', JSON.stringify([...new Set(await botones())]));
  let objetivo;
  for (const x of c) if (await x.evaluate((e, s) => e.value.startsWith(s), elegir)) { objetivo = x; break; }
  if (!objetivo) { console.log(`\n== ${nombre}: no encuentro el campo`); return; }
  await objetivo.click();
  await p.keyboard.down('Control'); await p.keyboard.press('A'); await p.keyboard.up('Control'); await p.keyboard.press('Backspace');
  if (valor) await p.keyboard.type(valor);
  await espera();
  console.log(`\n== ${nombre}: guardar = ${await pulsar(/^(save|guardar|publish|publicar)$/i)}`); await espera(3000);
  const despues = await leer(ruta);
  console.log('fichero cambiado:', despues !== antes);
  console.log('mensajes:', ((await texto()).match(/[^|]*(required|obligatori|must|https|invalid|error)[^|]*/gi) ?? []).slice(0, 8));
  if (despues !== antes) console.log(despues.split('\n').slice(0, 12).join('\n'));
  await p.screenshot({ path: `qa-capturas/cms-${nombre.replace(/\W+/g, '-')}.png` });
}
await intentar('titulo vacio', 'privacidad', 'Política', '');
await intentar('url sin https', 'joti-2026', 'https://www.jotajoti.info/', 'www.jotajoti.info');
await intentar('url solo https', 'joti-2026', 'https://chat', 'https://');
await intentar('url de modalidad vacia', 'portada', 'https://www.jotajoti.info/jota', '');
await intentar('linea de la direccion vacia', 'contacto', 'Parroquia', '');
await intentar('punto de inscripciones vacio', 'portada', 'Para chicos', '');

// ¿Se puede vaciar una lista entera?
await p.goto(`${base}/backoffice/index.html#/collections/paginas`, { waitUntil: 'networkidle2' }); await espera(2000);
await pulsar(/local repository|repositorio local/i); await espera(2000);
await abrirEntrada('contacto');
{
  const ruta = 'frontend/src/content/paginas/contacto.md';
  const antes = await leer(ruta);
  let quitados = 0;
  for (let i = 0; i < 12; i++) { const t = await pulsar(/^(remove|delete|quitar|eliminar)/i); if (!t) break; quitados++; await espera(500); }
  console.log(`\n== vaciar listas de Contacto: pulsados ${quitados} botones de quitar; guardar = ${await pulsar(/^save$/i)}`); await espera(3000);
  const despues = await leer(ruta);
  console.log('fichero cambiado:', despues !== antes); console.log(despues);
  console.log('mensajes:', ((await texto()).match(/[^|]*(required|must|at least|error)[^|]*/gi) ?? []).slice(0, 8));
  console.log('(botones)', JSON.stringify([...new Set(await botones())]));
}
await nav.close();
