// Abre cada página en Chrome a través del Compose y falla si la política de
// seguridad de contenido bloquea algo, si falla algún fichero de /assets, si la
// página no se pinta o si Angular no llega a cargar.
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
// sin dar el despliegue por roto. El resto de comprobaciones se les exige igual.
// - Jota-Joti en blanco (un .md tapa la página): lo arregla la PR #9. Quitar
//   esta entrada cuando esté en Develop.
const enBlancoConocidas = new Set(['/eventos/joti-2026']);

// Scripts de unpkg.com que la política del backoffice NO debe dejar cargar.
const scriptsProhibidos = [
  'https://unpkg.com/react@18.3.1/umd/react.production.min.js',
  'https://unpkg.com/@sveltia/cms@0.232.0/dist/sveltia-cms.js',
];

const pausa = (ms) => new Promise((listo) => setTimeout(listo, ms));

/** Devuelve los problemas de una página. Con `sinAssets` se corta /assets. */
async function revisar(navegador, ruta, { sinAssets = false } = {}) {
  const contexto = await navegador.createBrowserContext(); // sin caché compartida
  const pagina = await contexto.newPage();
  const problemas = [];
  const bloqueos = [];
  let scriptsCargados = 0;
  const esAsset = (url) => new URL(url).pathname.startsWith('/assets/');

  await pagina.exposeFunction('anotarBloqueo', (directiva, url) =>
    bloqueos.push({ directiva, url }),
  );
  await pagina.evaluateOnNewDocument(() => {
    document.addEventListener('securitypolicyviolation', (e) =>
      window.anotarBloqueo(e.violatedDirective, e.blockedURI),
    );
    localStorage.setItem('tema', 'claro');
  });
  pagina.on('pageerror', (error) => problemas.push(`Error: ${error.message}`));
  pagina.on('response', (respuesta) => {
    if (!esAsset(respuesta.url())) return;
    if (respuesta.status() >= 400) {
      problemas.push(`${respuesta.status()} en ${respuesta.url()}`);
    } else if (respuesta.url().endsWith('.js')) {
      scriptsCargados++;
    }
  });
  pagina.on('requestfailed', (peticion) => {
    if (esAsset(peticion.url())) {
      problemas.push(`No carga ${peticion.url()}: ${peticion.failure()?.errorText}`);
    }
  });
  if (sinAssets) {
    await pagina.setRequestInterception(true);
    pagina.on('request', (p) => (esAsset(p.url()) ? p.abort() : p.continue()));
  }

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
  await pausa(1500);

  if (!backoffice) {
    const tema = () => pagina.evaluate(() => document.documentElement.dataset.tema);
    // El script en línea de index.html aplica el tema guardado.
    if ((await tema()) !== 'claro') problemas.push('No se aplica el tema guardado');
    if (scriptsCargados === 0) problemas.push('No se ha cargado ningún script de /assets');
    // El HTML ya viene pintado: que el botón del tema responda demuestra que
    // Angular ha arrancado en el navegador.
    try {
      await pagina.click('app-header button[aria-pressed]');
      await pagina.waitForFunction(() => document.documentElement.dataset.tema === 'oscuro', {
        timeout: sinAssets ? 5_000 : 15_000,
      });
    } catch {
      problemas.push('Angular no carga: el botón del tema no responde');
    }
  }

  for (const { directiva, url } of bloqueos) problemas.push(`CSP: ${directiva} ${url}`);

  if (backoffice) {
    // Con la página ya revisada, se intenta cargar lo que debe estar prohibido.
    const antes = bloqueos.length;
    await pagina.evaluate((urls) => {
      for (const url of urls) {
        const script = document.createElement('script');
        script.src = url;
        document.head.append(script);
      }
    }, scriptsProhibidos);
    await pausa(2000);
    const bloqueados = bloqueos.slice(antes).map((b) => b.url);
    for (const url of scriptsProhibidos) {
      if (bloqueados.includes(url)) console.log(`      bloqueado, como debe: ${url}`);
      else problemas.push(`La CSP deja cargar ${url}`);
    }
  }

  await contexto.close();
  return [...new Set(problemas)];
}

const navegador = await puppeteer.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--ignore-certificate-errors'],
});
let fallos = 0;
try {
  for (const ruta of rutas) {
    const problemas = await revisar(navegador, ruta);
    console.log(`${problemas.length ? 'FALLO' : 'ok   '} ${ruta}`);
    for (const problema of problemas) console.log(`      ${problema}`);
    fallos += problemas.length ? 1 : 0;
  }

  // Prueba de la prueba: sin /assets tiene que detectar las dos roturas.
  const roto = await revisar(navegador, '/', { sinAssets: true });
  const detecta =
    roto.some((p) => p.startsWith('No carga ')) && roto.some((p) => p.startsWith('Angular no carga'));
  console.log(`${detecta ? 'ok   ' : 'FALLO'} sin /assets se detecta la rotura`);
  if (!detecta) {
    for (const problema of roto) console.log(`      ${problema}`);
    fallos++;
  }
} finally {
  await navegador.close();
}
process.exit(fallos ? 1 : 0);
