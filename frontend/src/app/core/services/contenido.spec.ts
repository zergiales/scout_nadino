import { TestBed } from '@angular/core/testing';

import { ANYO_FUNDACION, HORARIO_REUNIONES } from '../grupo';
import { SLUGS_LEGALES } from '../models/pagina';
import { SLUGS_SECCION } from '../models/seccion';
import { trocear } from '../texto-rico';
import { AlbumesService } from './albumes.service';
import { fecha, textoOpcional } from './contenido';
import { DocumentosService } from './documentos.service';
import { EventosService } from './eventos.service';
import { NoticiasService, fotoDePortada } from './noticias.service';
import { PaginasService } from './paginas.service';
import { SeccionesService } from './secciones.service';

/*
  Dos grupos de tests:

  1. El comportamiento de los servicios, con ficheros fijos que solo existen
     en memoria.
  2. Los .md reales de src/content: solo lo que debe cumplir cada fichero, para
     que si alguien lo rompe falle aquí y no en la web publicada. No se exige
     que haya ficheros concretos, ni ninguno: desde el backoffice se pueden
     borrar y cambiar (ver public/backoffice/config.yml) y eso no puede poner
     el CI en rojo. La excepción son las ramas, que no se crean ni se borran.

  En vitest el plugin de Analog no carga la lista de ficheros, así que se
  sustituyen injectContentFiles e injectContentFilesMap por unas que leen
  `contenido.ficheros` con las mismas librerías que usa Analog (front-matter
  para la cabecera, marked para el cuerpo) y en el mismo formato de salida.
*/
const contenido = vi.hoisted(() => ({ ficheros: {} as Record<string, string> }));

vi.mock('@analogjs/content', async () => {
  const frontMatter = (await import('front-matter')).default;
  const { marked } = await import('marked');
  return {
    injectContentFiles: (filtro: (f: { filename: string }) => boolean) =>
      Object.entries(contenido.ficheros)
        .map(([filename, bruto]) => ({
          filename,
          slug: filename.split('/').pop()!.replace(/\.md$/, ''),
          attributes: frontMatter<Record<string, unknown>>(bruto).attributes,
        }))
        .filter(filtro),
    injectContentFilesMap: () =>
      Object.fromEntries(
        Object.entries(contenido.ficheros).map(([filename, bruto]) => {
          const { frontmatter, body } = frontMatter(bruto);
          return [
            filename,
            async () => `---\n${frontmatter}\n---\n\n${await marked.parse(body)}`,
          ];
        }),
      ),
  };
});

/** Un .md con esa cabecera (líneas YAML) y ese cuerpo. */
const md = (cabecera: string[], cuerpo = '') => ['---', ...cabecera, '---', '', cuerpo].join('\n');

/** Deja como contenido de una carpeta de src/content los ficheros dados. */
function conFicheros(carpeta: string, ficheros: Record<string, string>): void {
  contenido.ficheros = Object.fromEntries(
    Object.entries(ficheros).map(([slug, bruto]) => [`/src/content/${carpeta}/${slug}.md`, bruto]),
  );
}

const slugs = (lista: { slug: string }[]) => lista.map((elemento) => elemento.slug);

/* Páginas fijas: su colección en el backoffice y lo que lee PaginasService. */

interface Campo {
  name: string;
  widget: string;
  fields?: Campo[];
  field?: Campo;
  options?: { value: string }[];
  pattern?: [string, string];
}

interface PaginaDelBackoffice {
  name: string;
  file: string;
  fields: Campo[];
}

/** Las páginas declaradas en la colección «paginas» de config.yml. */
async function paginasDelBackoffice(): Promise<PaginaDelBackoffice[]> {
  const frontMatter = (await import('front-matter')).default;
  const [yaml] = Object.values(
    import.meta.glob('/public/backoffice/config.yml', {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>,
  );
  // front-matter ya trae un lector de YAML: así no hace falta otro.
  const config = frontMatter<{
    collections: { name: string; files?: PaginaDelBackoffice[] }[];
  }>(`---\n${yaml}\n---\n`).attributes;
  return config.collections.find((c) => c.name === 'paginas')!.files!;
}

/** Todas las páginas tal como las entrega el servicio, por slug. */
function leerPaginas(): Record<string, unknown> {
  const servicio = TestBed.inject(PaginasService);
  return {
    portada: servicio.portada(),
    conocenos: servicio.conocenos(),
    contacto: servicio.contacto(),
    preinscripcion: servicio.preinscripcion(),
    'joti-2026': servicio.joti2026(),
    ...Object.fromEntries(SLUGS_LEGALES.map((slug) => [slug, servicio.legal(slug)()])),
  };
}

/** Cada texto con su ruta («portada.joti.titulo»). Una lista vacía no da ninguno. */
function textosDe(valor: unknown, ruta: string): [string, string][] {
  if (typeof valor === 'string') return [[ruta, valor]];
  return Object.entries(valor as object).flatMap(([clave, hijo]) =>
    textosDe(hijo, `${ruta}.${clave}`),
  );
}

/** Los textos que las páginas pintan con `[appTextoRico]`. */
const CON_FORMATO =
  /^(contacto\.intro|contacto\.necesidades\.casos\.\d+\.respuesta|preinscripcion\.intro|joti-2026\.apartados\.\d+\.parrafos\.\d+|(aviso-legal|privacidad|cookies|accesibilidad)\.texto)$/;

/** Rutas de las páginas fijas de la web («/», «/contacto»…). */
const RUTAS = Object.keys(import.meta.glob('/src/app/pages/**/*.page.ts'))
  .filter((fichero) => !fichero.includes('['))
  .map((fichero) =>
    fichero
      .replace(/^\/src\/app\/pages/, '')
      .replace(/\.page\.ts$/, '')
      .replace(/(?<=\/)index$/, '')
      .replace(/(?<=.)\/$/, ''),
  );

/** Lo que se publica desde public/. Solo se usan los nombres. */
const PUBLICOS = Object.keys(import.meta.glob('/public/**/*', { query: '?url' })).map((fichero) =>
  fichero.replace(/^\/public/, ''),
);

/** Un destino con «%XX» mal escrito se deja como está: saldrá como que no existe. */
function sinCodificar(ruta: string): string {
  try {
    return decodeURIComponent(ruta);
  } catch {
    return ruta;
  }
}

/** Lo que se vería mal en un texto: formato a medias o enlaces que no llevan a nada. */
function fallosDeFormato(texto: string, admiteFormato: boolean, publicos = PUBLICOS): string[] {
  if (!admiteFormato) {
    return /\*\*|\]\s*\(/.test(texto) ? [`aquí no se admite formato: ${texto}`] : [];
  }
  const fallos = trocear(texto)
    .filter((trozo) => trozo.tipo === 'texto' && /\*\*|\]\s*\(/.test(trozo.texto))
    .map((trozo) => `formato mal escrito: ${trozo.texto}`);
  // Los destinos se sacan con trocear(), para entenderlos igual que la web.
  for (const [marca, destino] of texto.matchAll(/\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g)) {
    const [enlace] = trocear(`[x${marca}`);
    if (enlace.tipo === 'interno' || enlace.tipo === 'directo') {
      // «ficha%20salud.pdf» es el fichero «ficha salud.pdf».
      const ruta = sinCodificar(destino.split(/[?#]/)[0].replace(/(?<=.)\/$/, ''));
      if (!RUTAS.includes(ruta) && !publicos.includes(ruta)) {
        fallos.push(`no existe: ${destino}`);
      }
    } else if (enlace.tipo !== 'externo') {
      fallos.push(`se quedaría sin enlace: ${destino}`);
    }
  }
  return fallos;
}

/** Datos inventados con la forma que declaran los campos de config.yml. */
function datosDePrueba(campos: Campo[], ruta: string): Record<string, unknown> {
  const valor = (campo: Campo, donde: string): unknown => {
    if (campo.widget === 'object') return datosDePrueba(campo.fields!, donde);
    if (campo.widget === 'list') {
      return [
        campo.fields ? datosDePrueba(campo.fields, donde) : valor(campo.field!, `${donde} (1)`),
      ];
    }
    return campo.options ? campo.options[0].value : donde;
  };
  return Object.fromEntries(
    campos.map((campo) => [campo.name, valor(campo, `${ruta} ${campo.name}`)]),
  );
}

/** El .md no trae campos que el backoffice no conozca (al guardar se perderían). */
function sinCamposDesconocidos(campos: Campo[], datos: object, ruta: string): void {
  for (const [nombre, valor] of Object.entries(datos)) {
    const campo = campos.find((c) => c.name === nombre);
    expect(campo, `${ruta} → ${nombre}`).toBeDefined();
    if (!campo?.fields) continue;
    for (const grupo of campo.widget === 'list' ? (valor as object[]) : [valor as object]) {
      sinCamposDesconocidos(campo.fields, grupo, `${ruta} → ${nombre}`);
    }
  }
}

describe('Servicios de contenido, con datos fijos', () => {
  beforeEach(() => {
    contenido.ficheros = {};
  });

  it('sin ningún fichero, todas las colecciones salen vacías', () => {
    expect(TestBed.inject(SeccionesService).todas()).toEqual([]);
    expect(TestBed.inject(EventosService).todos()).toEqual([]);
    expect(TestBed.inject(DocumentosService).todos()).toEqual([]);
    expect(TestBed.inject(NoticiasService).todas()).toEqual([]);
    expect(TestBed.inject(AlbumesService).todos()).toEqual([]);
  });

  it('PaginasService: sin ficheros, las páginas salen en blanco y sin fallar', () => {
    const textos = textosDe(leerPaginas(), 'paginas');

    expect(textos.filter(([, texto]) => texto !== '')).toEqual([]);
  });

  it('PaginasService: sustituye las marcas de los datos del grupo y solo esas', () => {
    conFicheros('paginas', {
      portada: md(["intro: 'Desde {anyoFundacion}, {horario}. {otra} {constructor}'"]),
    });

    expect(TestBed.inject(PaginasService).portada().intro).toBe(
      `Desde ${ANYO_FUNDACION}, ${HORARIO_REUNIONES}. {otra} {constructor}`,
    );
  });

  it('PaginasService: admite listas vacías y descarta lo que no entiende', () => {
    conFicheros('paginas', {
      portada: md([
        'inscripciones: { puntos: [] }',
        'joti: { modalidades: [{}, { icono: otro, titulo: Uno }] }',
      ]),
      conocenos: md(['metodo: texto suelto']),
    });
    const servicio = TestBed.inject(PaginasService);

    expect(servicio.portada().inscripciones.puntos).toEqual([]);
    expect(servicio.portada().joti.modalidades).toEqual([
      { icono: '', titulo: 'Uno', texto: '', url: '' },
    ]);
    expect(servicio.conocenos().metodo.ideas).toEqual([]);
  });

  it('Backoffice: PaginasService lee todos los campos de config.yml, y ninguno más', async () => {
    const paginas = await paginasDelBackoffice();
    const datos = Object.fromEntries(
      paginas.map(({ name, fields }) => [name, datosDePrueba(fields, name)]),
    );
    // El JSON también es YAML.
    conFicheros(
      'paginas',
      Object.fromEntries(
        Object.entries(datos).map(([slug, campos]) => [slug, md([JSON.stringify(campos)])]),
      ),
    );

    expect(leerPaginas()).toEqual(datos);
  });

  it('Backoffice: las direcciones web piden https y algo detrás, sin espacios', async () => {
    const patrones: string[] = [];
    const buscar = (campos: Campo[]) =>
      campos.forEach((campo) => {
        if (campo.name === 'url') patrones.push(campo.pattern![0]);
        buscar(campo.fields ?? []);
      });
    for (const { fields } of await paginasDelBackoffice()) buscar(fields);

    expect(patrones.length).toBeGreaterThan(0);
    for (const patron of patrones) {
      const admite = (url: string) => new RegExp(patron).test(url);
      expect(admite('https://example.org/a?b=1#c')).toBe(true);
      for (const mala of ['https://', 'https:///a', 'https://example.org/a b', 'http://a.org']) {
        expect(admite(mala), mala).toBe(false);
      }
    }
  });

  it('fallosDeFormato(): señala los enlaces rotos y los que se quedarían en texto', () => {
    // Ficheros inventados: los de public/ se pueden borrar desde el backoffice.
    const publicos = ['/documentos/ejemplo.pdf', '/documentos/ficha (1).pdf'];
    const bien =
      '**A** [b](/contacto) [c](/ramas#lobatos) [d](/documentos/ejemplo.pdf) ' +
      '[e](https://example.org) [f](mailto:a@example.org) [g](/) [h](/documentos/ficha%20(1).pdf)';
    expect(fallosDeFormato(bien, true, publicos)).toEqual([]);

    for (const mal of [
      '[a](/no-existe)',
      '[a](/documentos/no-existe.pdf)',
      '[a](contacto)',
      '[a](#lobatos)',
      '[a](http://example.org)',
      '[a] (/contacto)',
      '[a](/con espacio.pdf)',
      '[a](/documentos/mal%.pdf)',
      '**sin cerrar',
    ]) {
      expect(fallosDeFormato(mal, true, publicos), mal).not.toEqual([]);
    }
    expect(fallosDeFormato('[a](/contacto)', false)).not.toEqual([]);
  });

  it('SeccionesService: ordena por «orden», pone el token de color e ignora ramas desconocidas', () => {
    conFicheros('secciones', {
      lobatos: md(['nombre: Lobatos', 'orden: 2', "queHacen: ['Juegos']"]),
      castores: md(['nombre: Castores', 'orden: 1']),
      otra: md(['nombre: Otra', 'orden: 0']),
    });

    const secciones = TestBed.inject(SeccionesService).todas();

    expect(slugs(secciones)).toEqual(['castores', 'lobatos']);
    expect(secciones[1]).toMatchObject({
      nombre: 'Lobatos',
      queHacen: ['Juegos'],
      color: 'var(--color-lobatos)',
    });
  });

  it('EventosService: ordena por fecha, con o sin comillas, y descarta el que no la tiene', () => {
    conFicheros('eventos', {
      despues: md(['titulo: Después', "inicio: '2000-02-01'", "fin: ''", "lugar: ''"]),
      antes: md([
        'titulo: Antes',
        'inicio: 2000-01-01',
        'fin: 2000-01-03',
        'ramas: [lobatos, no-existe]',
      ]),
      'sin-fecha': md(['titulo: Sin fecha']),
    });

    const eventos = TestBed.inject(EventosService).todos();

    expect(slugs(eventos)).toEqual(['antes', 'despues']);
    expect(eventos[0]).toMatchObject({
      inicio: '2000-01-01',
      fin: '2000-01-03',
      ramas: ['lobatos'],
    });
    expect(eventos[1]).toMatchObject({ fin: undefined, lugar: undefined, ramas: [] });
  });

  it('DocumentosService: ordena por título, admite Word y descarta lo que no se puede mostrar', () => {
    const documento = (titulo: string, fichero: string, categoria: string, formato = 'PDF') =>
      md([
        `titulo: ${titulo}`,
        `fichero: '${fichero}'`,
        `categoria: ${categoria}`,
        `formato: ${formato}`,
      ]);
    conFicheros('documentos', {
      material: documento('Material', '/documentos/material.pdf', 'actividades'),
      ficha: documento('Ficha', '/documentos/Ficha de salud.docx', 'inscripcion', 'Word'),
      'sin-fichero': documento('Sin fichero', '', 'inscripcion'),
      'sin-categoria': documento('Sin categoría', '/documentos/x.pdf', 'otra'),
    });

    const documentos = TestBed.inject(DocumentosService).todos();

    expect(slugs(documentos)).toEqual(['ficha', 'material']);
    expect(documentos[0]).toMatchObject({
      fichero: '/documentos/Ficha de salud.docx',
      formato: 'Word',
    });
  });

  it('NoticiasService: de la más reciente a la más antigua, sin las que no tienen fecha', () => {
    conFicheros('noticias', {
      antigua: md(['titulo: Antigua', "fecha: '2000-01-01'"]),
      reciente: md(['titulo: Reciente', 'fecha: 2000-01-02']),
      'sin-fecha': md(['titulo: Sin fecha']),
    });

    const noticias = TestBed.inject(NoticiasService).todas();

    expect(slugs(noticias)).toEqual(['reciente', 'antigua']);
    expect(noticias[0].fecha).toBe('2000-01-02');
  });

  it('NoticiasService: carga el texto completo ya en HTML, sin el frontmatter', async () => {
    conFicheros('noticias', {
      noticia: md(['titulo: Noticia', "fecha: '2000-01-01'"], 'Texto con **negrita**.'),
    });
    const servicio = TestBed.inject(NoticiasService);

    await vi.waitFor(() => expect(servicio.cuerpo('noticia')).not.toBe(''));
    expect(servicio.cuerpo('noticia')).toContain('<strong>negrita</strong>');
    expect(servicio.cuerpo('noticia')).not.toContain('titulo:');
    expect(servicio.cuerpo('no-existe')).toBe('');
  });

  it('AlbumesService: solo enlaces https, y los del año más reciente primero', () => {
    conFicheros('albumes', {
      '2000-campamento': md(['titulo: A', 'enlace: https://example.org/a']),
      '2001-campamento': md(['titulo: B', 'enlace: https://example.org/b']),
      '2002-inseguro': md(['titulo: C', 'enlace: http://example.org/c']),
    });

    expect(slugs(TestBed.inject(AlbumesService).todos())).toEqual([
      '2001-campamento',
      '2000-campamento',
    ]);
  });

  it('fotoDePortada(): sin descripción no hay foto', () => {
    expect(fotoDePortada({ portada: '/img/a.webp', portadaAlt: 'Tiendas en un pinar' })).toEqual({
      portada: '/img/a.webp',
      portadaAlt: 'Tiendas en un pinar',
    });
    expect(fotoDePortada({ portada: '/img/a.webp' })).toEqual({});
    expect(fotoDePortada({ portada: '/img/a.webp', portadaAlt: '' })).toEqual({});
    expect(fotoDePortada({})).toEqual({});
  });

  it('fecha(): una fecha sin comillas en el YAML llega como Date y sale igual', () => {
    expect(fecha(new Date('2026-10-16T00:00:00Z'))).toBe('2026-10-16');
    expect(fecha('2026-10-16')).toBe('2026-10-16');
    expect(fecha(undefined)).toBe('');
  });
});

describe('Contenido real de src/content', () => {
  const reales = import.meta.glob('/src/content/**/*.md', {
    query: '?raw',
    import: 'default',
    eager: true,
  }) as Record<string, string>;
  const AAAA_MM_DD = /^\d{4}-\d{2}-\d{2}$/;

  beforeEach(() => {
    contenido.ficheros = reales;
  });

  /** Los .md reales de una carpeta: su slug y su contenido en bruto. */
  const deCarpeta = (carpeta: string) =>
    Object.entries(reales)
      .filter(([ruta]) => ruta.startsWith(`/src/content/${carpeta}/`))
      .map(([ruta, bruto]) => ({ slug: ruta.split('/').pop()!.replace(/\.md$/, ''), bruto }));

  /** El servicio no ha descartado ningún .md de la carpeta. */
  const esperarTodos = (carpeta: string, leidos: { slug: string }[]) =>
    expect(slugs(leidos).sort()).toEqual(slugs(deCarpeta(carpeta)).sort());

  it('Ramas: están las cinco, cada una con nombre, actividades y su color', () => {
    const secciones = TestBed.inject(SeccionesService).todas();

    // El orden lo decide quien edita: aquí solo importa que estén.
    expect(slugs(secciones).sort()).toEqual([...SLUGS_SECCION].sort());
    for (const seccion of secciones) {
      expect(seccion.nombre, seccion.slug).not.toBe('');
      expect(seccion.queHacen.length, seccion.slug).toBeGreaterThan(0);
      expect(seccion.color).toBe(`var(--color-${seccion.slug})`);
    }
  });

  it('Eventos: cada uno tiene título, descripción y fechas AAAA-MM-DD', () => {
    const eventos = TestBed.inject(EventosService).todos();

    esperarTodos('eventos', eventos);
    for (const evento of eventos) {
      expect(evento.titulo, evento.slug).not.toBe('');
      expect(evento.descripcion, evento.slug).not.toBe('');
      expect(evento.inicio, evento.slug).toMatch(AAAA_MM_DD);
      if (evento.fin) expect(evento.fin, evento.slug).toMatch(AAAA_MM_DD);
    }
  });

  it('Documentos: cada uno tiene título, una categoría válida y un fichero enlazable', () => {
    const documentos = TestBed.inject(DocumentosService).todos();

    esperarTodos('documentos', documentos);
    for (const documento of documentos) {
      expect(documento.titulo, documento.slug).not.toBe('');
      // El nombre y la extensión los pone quien sube el fichero (PDF o Word).
      expect(documento.fichero, documento.slug).toMatch(/^(\/|https:\/\/)/);
    }
  });

  it('Noticias: cada una tiene título, resumen y fecha AAAA-MM-DD', () => {
    const noticias = TestBed.inject(NoticiasService).todas();

    esperarTodos('noticias', noticias);
    for (const noticia of noticias) {
      expect(noticia.titulo, noticia.slug).not.toBe('');
      expect(noticia.resumen, noticia.slug).not.toBe('');
      expect(noticia.fecha, noticia.slug).toMatch(AAAA_MM_DD);
    }
  });

  it('Noticias: ningún .md trae foto de portada sin su descripción', async () => {
    // Se mira el fichero en bruto: el servicio ya esconde la foto sin
    // descripción, y aquí se quiere saber que alguien se la dejó.
    const frontMatter = (await import('front-matter')).default;

    const sinDescripcion = deCarpeta('noticias')
      .filter(({ bruto }) => {
        const { portada, portadaAlt } = frontMatter<Record<string, unknown>>(bruto).attributes;
        return textoOpcional(portada) && !textoOpcional(portadaAlt);
      })
      .map(({ slug }) => slug);
    expect(sinDescripcion).toEqual([]);
  });

  it('Páginas: están las que declara el backoffice, sin campos que él no conozca', async () => {
    const frontMatter = (await import('front-matter')).default;
    const paginas = await paginasDelBackoffice();

    expect(paginas.map((p) => p.file).sort()).toEqual(
      deCarpeta('paginas')
        .map(({ slug }) => `frontend/src/content/paginas/${slug}.md`)
        .sort(),
    );
    for (const { slug, bruto } of deCarpeta('paginas')) {
      const { fields } = paginas.find((p) => p.name === slug)!;
      sinCamposDesconocidos(fields, frontMatter<object>(bruto).attributes, slug);
    }
  });

  it('Páginas: ningún texto queda vacío ni con una marca sin sustituir', () => {
    const textos = textosDe(leerPaginas(), 'paginas');

    expect(textos.filter(([, texto]) => texto === '' || /\{\w+\}/.test(texto))).toEqual([]);
  });

  it('Páginas: los enlaces llevan a algún sitio y el formato está bien escrito', () => {
    const fallos = Object.entries(leerPaginas())
      .flatMap(([slug, pagina]) => textosDe(pagina, slug))
      .flatMap(([ruta, texto]) =>
        ruta.endsWith('.url')
          ? /^https:\/\/[^/\s]\S*$/.test(texto)
            ? []
            : [`${ruta}: ${texto}`]
          : fallosDeFormato(texto, CON_FORMATO.test(ruta)).map((fallo) => `${ruta}: ${fallo}`),
      );

    expect(fallos).toEqual([]);
  });

  it('Álbumes: cada uno tiene título y un enlace https', () => {
    const albumes = TestBed.inject(AlbumesService).todos();

    esperarTodos('albumes', albumes);
    for (const album of albumes) {
      expect(album.titulo, album.slug).not.toBe('');
    }
  });
});
