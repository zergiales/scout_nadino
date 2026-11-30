import { TestBed } from '@angular/core/testing';

import { SLUGS_SECCION } from '../models/seccion';
import { AlbumesService } from './albumes.service';
import { fecha, textoOpcional } from './contenido';
import { DocumentosService } from './documentos.service';
import { EventosService } from './eventos.service';
import { NoticiasService, fotoDePortada } from './noticias.service';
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

  it('Álbumes: cada uno tiene título y un enlace https', () => {
    const albumes = TestBed.inject(AlbumesService).todos();

    esperarTodos('albumes', albumes);
    for (const album of albumes) {
      expect(album.titulo, album.slug).not.toBe('');
    }
  });
});
