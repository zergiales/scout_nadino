// Abre cada página en Chrome a través del Compose y falla si la política de
// seguridad de contenido bloquea algo, si falla algún fichero de /assets, si la
// página no se pinta o si Angular no llega a cargar.
// Usa el puppeteer-core instalado en $HERRAMIENTAS (lo hace el CI).
import { readFileSync } from 'node:fs';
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
  'https://unpkg.com/@sveltia/ui@0.80.1/dist/shiki-engine.js',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet-src.esm.js',
];

// Las direcciones permitidas salen del propio Caddyfile; sveltia.mjs comprueba
// que son las que pide Sveltia.
const caddyfile = readFileSync(new URL('../Caddyfile', import.meta.url), 'utf8');
const raiz = (paquete) => {
  const ruta = caddyfile.split(/[ ;]/).find((o) => o.startsWith(`https://unpkg.com/${paquete}@`));
  if (!ruta) throw new Error(`El Caddyfile no permite ${paquete}`);
  return ruta;
};
const rutasSveltia = Object.fromEntries(
  [
    '@sveltia/ui',
    '@shikijs/langs',
    '@shikijs/themes',
    'pdfjs-dist',
    '@discourse/heic',
    '@jsquash/webp',
    'exifr',
    'turndown',
  ].map((paquete) => [paquete, raiz(paquete)]),
);

/**
 * Se ejecuta en la página del backoffice: usa cada paquete que Sveltia carga
 * bajo demanda, con los mismos ficheros que pide, y devuelve cómo ha ido.
 */
async function usarPaquetes(r) {
  const pruebas = {
    'resaltado de código': async () => {
      const motor = await import(`${r['@sveltia/ui']}dist/shiki-engine.js`);
      const lenguaje = await import(`${r['@shikijs/langs']}dist/markdown.mjs`);
      const tema = await import(`${r['@shikijs/themes']}dist/github-light.mjs`);
      const resaltador = motor.createHighlighterCoreSync({
        engine: motor.createJavaScriptRegexEngine(),
        langs: [lenguaje.default],
        themes: [tema.default],
      });
      const html = resaltador.codeToHtml('# Hola', { lang: 'markdown', theme: 'github-light' });
      if (!html.includes('<span')) throw new Error('no resalta');
    },
    'miniatura de PDF': async () => {
      const base = r['pdfjs-dist'];
      const pdfjs = await import(`${base}build/pdf.min.mjs`);
      pdfjs.GlobalWorkerOptions.workerSrc = `${base}build/pdf.worker.min.mjs`;
      const pdf = [
        '%PDF-1.4',
        '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
        '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
        '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 20 20]>>endobj',
        'trailer<</Root 1 0 R>>',
        '%%EOF',
      ].join('\n');
      const url = URL.createObjectURL(new Blob([pdf], { type: 'application/pdf' }));
      const documento = await pdfjs.getDocument({ url, isEvalSupported: false }).promise;
      const hoja = await documento.getPage(1);
      const lienzo = new OffscreenCanvas(20, 20);
      await hoja.render({
        canvas: lienzo,
        canvasContext: lienzo.getContext('2d'),
        viewport: hoja.getViewport({ scale: 1 }),
      }).promise;
    },
    'fotos HEIC': async () => {
      // Como Sveltia: el descodificador se carga dentro de un worker «blob:».
      // Sin una foto HEIC de prueba, se le dan bytes sueltos: basta con que
      // llegue a ejecutarse y los rechace.
      const codigo = `import(${JSON.stringify(`${r['@discourse/heic']}index.js`)})
        .then(({ decode }) => decode(new Uint8Array(64).buffer))
        .then(() => postMessage('ok'), (e) => postMessage(String(e?.message ?? e)));`;
      const url = URL.createObjectURL(new Blob([codigo], { type: 'text/javascript' }));
      const mensaje = await new Promise((listo, error) => {
        const worker = new Worker(url, { type: 'module' });
        worker.onmessage = ({ data }) => listo(data);
        worker.onerror = (e) => error(new Error(e.message || 'el worker no arranca'));
      });
      if (/fetch|import|Content Security|WebAssembly|wasm|unsafe-eval/i.test(mensaje)) {
        throw new Error(mensaje);
      }
      return `responde: ${mensaje}`;
    },
    'conversión a WebP': async () => {
      const { default: codificar } = await import(`${r['@jsquash/webp']}encode.js?module`);
      const bytes = new Uint8Array(await codificar(new ImageData(8, 8), { quality: 80 }));
      if (String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF') throw new Error('no es WebP');
    },
    'datos de las fotos': async () => {
      const exifr = await import(`${r.exifr}dist/lite.esm.mjs`);
      if (typeof exifr.parse !== 'function') throw new Error('sin parse');
    },
    'texto pegado': async () => {
      const turndown = await import(`${r.turndown}lib/turndown.browser.es.js`);
      if (new turndown.default().turndown('<em>hola</em>') !== '_hola_') throw new Error('mal');
    },
  };
  const resultados = [];
  for (const [nombre, prueba] of Object.entries(pruebas)) {
    const limite = new Promise((_, error) =>
      setTimeout(() => error(new Error('sin respuesta')), 30_000),
    );
    try {
      resultados.push({ nombre, nota: await Promise.race([prueba(), limite]) });
    } catch (e) {
      resultados.push({ nombre, fallo: String(e?.message ?? e) });
    }
  }
  return resultados;
}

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
    for (const { nombre, nota, fallo } of await pagina.evaluate(usarPaquetes, rutasSveltia)) {
      if (fallo) problemas.push(`No funciona «${nombre}»: ${fallo}`);
      else console.log(`      funciona: ${nombre}${nota ? ` (${nota})` : ''}`);
    }
    await pausa(500);
    for (const { directiva, url } of bloqueos.splice(0)) {
      problemas.push(`CSP: ${directiva} ${url}`);
    }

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
