// QA: axe sobre los build con contenido roto.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { existsSync } from 'node:fs';
const inst = createRequire(join(process.env.HERRAMIENTAS, 'package.json'));
const puppeteer = inst('puppeteer-core'), axe = inst('axe-core');
const nav = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome' });
let puerto = 4200;
for (const e of 'ABDEJL') {
  if (!existsSync(`/tmp/dist-${e}`)) continue;
  const s = spawn('npx', ['vite', 'preview', '--outDir', `/tmp/dist-${e}`, '--port', String(++puerto), '--strictPort'], { detached: true, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 4000));
  for (const ruta of ['/', '/conocenos/', '/contacto/', '/preinscripcion/', '/eventos/joti-2026/', '/legal/privacidad/']) {
    const p = await nav.newPage();
    const errores = [];
    await p.setRequestInterception(true);
    p.on('request', (q) => (new URL(q.url()).hostname === 'localhost' ? q.continue() : q.abort()));
    p.on('pageerror', (x) => errores.push(x.message));
    await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await p.goto(`http://localhost:${puerto}${ruta}`, { waitUntil: 'networkidle0' });
    await p.addScriptTag({ content: axe.source });
    const { violations } = await p.evaluate(() => window.axe.run(document));
    if (violations.length || errores.length)
      console.log(`escenario ${e} ${ruta}: ${violations.map((v) => `${v.id}(${v.impact}) x${v.nodes.length}`).join(', ')} ${errores.join('|')}`);
    await p.close();
  }
  console.log(`escenario ${e} revisado`);
  process.kill(-s.pid);
}
await nav.close();
