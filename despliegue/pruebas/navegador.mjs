// Abre cada página en Chrome a través del Compose y falla si la política de
// seguridad de contenido bloquea algo o si la página no llega a pintarse.
// Usa el puppeteer-core instalado en $HERRAMIENTAS (lo hace el CI).
import { createRequire } from 'node:module';
import { join } from 'node:path';

const requerir = createRequire(join(process.env.HERRAMIENTAS, 'package.json'));
const puppeteer = requerir('puppeteer-core');

const base = process.argv[2] ?? 'https://localhost';
const rutas = [
  '/', '/conocenos', '/ramas', '/preinscripcion', '/contacto', '/eventos',
  '/eventos/joti-2026', '/documentos', '/acceso', '/legal/aviso-legal',
  '/legal/privacidad', '/legal/cookies', '/legal/accesibilidad', '/no-existe',
  '/backoffice/index.html',
];

// Fallos del frontend que ya existían antes y se arreglan en otra PR: se avisa,
// sin dar el despliegue por roto. La CSP se les exige igual.
// - Jota-Joti en blanco (un .md tapa la página): lo arregla la PR #9. Quitar
//   esta entrada cuando esté en Develop.
const enBlancoConocidas = new Set(['/eventos/joti-2026']);

const navegador = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--ignore-certificate-errors'],
});
let fallos = 0;
try {
  for (const ruta of rutas) {
    const pagina = await navegador.newPage();
    const problemas = [];
    await pagina.exposeFunction('anotarBloqueo', (texto) => problemas.push(`CSP: ${texto}`));
    await pagina.evaluateOnNewDocument(() => {
      document.addEventListener('securitypolicyviolation', (e) =>
        window.anotarBloqueo(`${e.violatedDirective} ${e.blockedURI} ${e.sample}`),
      );
      localStorage.setItem('tema', 'claro');
    });
    pagina.on('pageerror', (error) => problemas.push(`Error: ${error.message}`));

    await pagina.goto(base + ruta, { waitUntil: 'networkidle2', timeout: 60_000 });
    const backoffice = ruta.startsWith('/backoffice');
    try {
      // El backoffice está listo cuando Sveltia pinta su botón de entrada.
      await pagina.waitForSelector(backoffice ? 'button' : 'h1', { timeout: 30_000 });
    } catch {
      if (enBlancoConocidas.has(ruta)) {
        console.log(`::warning::${ruta} sale en blanco (fallo conocido, PR #9)`);
      } else {
        problemas.push('La página no llega a pintarse');
      }
    }
    // Margen para lo que se carga después de pintar (mapa, datos).
    await new Promise((listo) => setTimeout(listo, 1500));
    if (!backoffice) {
      // El script en línea de index.html aplica el tema guardado.
      const tema = await pagina.evaluate(() => document.documentElement.dataset.tema);
      if (tema !== 'claro') problemas.push(`No se aplica el tema guardado (${tema})`);
    }
    console.log(`${problemas.length ? 'FALLO' : 'ok   '} ${ruta}`);
    for (const problema of new Set(problemas)) console.log(`      ${problema}`);
    fallos += problemas.length ? 1 : 0;
    await pagina.close();
  }
} finally {
  await navegador.close();
}
process.exit(fallos ? 1 : 0);
