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
const ver = (re, antes, despues, max = 25) => {
  let n = 0;
  let ultimo = -1e9;
  for (const m of texto.matchAll(re)) {
    if (m.index - ultimo < despues) continue;
    ultimo = m.index;
    console.log(`--- ${m[0]} @${m.index}\n${texto.slice(Math.max(0, m.index - antes), m.index + despues)}`);
    if (++n === max) break;
  }
};
ver(/\bSge\b/g, 200, 900, 6);
ver(/dependencies:\{"@cfworker/g, 0, 1500, 2);
ver(/\bcTe=/g, 100, 200, 2);
ver(/Ade=|name:`@sveltia\/ui\/code-highlight|loadEngine\(/g, 200, 300, 6);
for (const u of [
  '@sveltia/ui@0.80.2/dist/shiki-engine.js',
  '@discourse/heic@1.0.0/index.js',
  '@jsquash/webp@1.5.0/encode.js?module',
  'exifr@7.1.3/dist/lite.esm.mjs',
  'turndown@7.2.4/lib/turndown.browser.es.js',
  'pdfjs-dist@6.4.299/build/pdf.min.mjs',
  '@shikijs/langs@4.5.0/dist/markdown.mjs',
]) {
  const r = await fetch(`https://unpkg.com/${u}`);
  const t = await r.text();
  console.log(`=== ${u} -> ${r.status} ${r.url} ${t.length}`);
  const imports = t.match(/(\bfrom\s*|\bimport\s*\(?\s*)["'`][^"'`\n]{1,200}["'`]/g) ?? [];
  console.log([...new Set(imports)].slice(0, 30).join('\n'));
  console.log('wasm', /WebAssembly/.test(t), 'eval', /\beval\(|new Function/.test(t));
}
