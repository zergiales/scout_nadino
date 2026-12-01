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
ver(/\bcH\(/g, 100, 250, 40);
ver(/\blH\(/g, 100, 250);
ver(/\bgH\(|\bbTe\(\)|\byTe=/g, 100, 900, 10);
ver(/\bGW\b/g, 80, 250);
ver(/\b(EDe|DDe|KW)\b/g, 150, 300, 12);
ver(/[ ,;]Sge=|\$E=`|[ ,;]LO=`/g, 50, 500, 6);
ver(/\bgTe\(/g, 100, 200);
ver(/\bmTe\(/g, 100, 200, 6);
ver(/https:\/\/(?!github\.com|developer|www\.w3|svelte\.dev)[a-z0-9.-]*(cdn|unpkg|esm|googleapis|gstatic|tile)[a-z0-9.-]*/g, 60, 160, 40);
