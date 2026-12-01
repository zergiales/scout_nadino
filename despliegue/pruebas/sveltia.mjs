// Temporal: enseña qué pide a unpkg.com la versión fijada de Sveltia.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const html = readFileSync(
  new URL('../../frontend/public/backoffice/index.html', import.meta.url),
  'utf8',
);
const url = /src="(https:\/\/unpkg\.com\/@sveltia\/cms@[^"]+)"/.exec(html)[1];
const huella = /integrity="sha384-([^"]+)"/.exec(html)[1];
const codigo = Buffer.from(await (await fetch(url)).arrayBuffer());
console.log(url, codigo.length, createHash('sha384').update(codigo).digest('base64') === huella);
const texto = codigo.toString('utf8');
const vistos = [];
for (const m of texto.matchAll(/unpkg|jsdelivr|esm\.sh|\bimport\(|importScripts|new (Shared)?Worker\(|WebAssembly/g)) {
  if (vistos.some((i) => Math.abs(i - m.index) < 200)) continue;
  vistos.push(m.index);
  console.log(`--- ${m[0]} @${m.index}\n${texto.slice(Math.max(0, m.index - 300), m.index + 400)}`);
}
for (const paquete of ['@sveltia/ui', '@shikijs', 'pdfjs-dist', 'leaflet', 'shiki']) {
  let n = 0;
  for (let i = texto.indexOf(paquete); i >= 0 && n < 6; i = texto.indexOf(paquete, i + 400), n++) {
    console.log(`--- «${paquete}» @${i}\n${texto.slice(Math.max(0, i - 200), i + 300)}`);
  }
}
const meta = await fetch(url.replace(/dist\/.*/, 'package.json'));
console.log(await meta.text());
