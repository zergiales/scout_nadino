/*
  Los textos de las páginas fijas, uno por fichero de `src/content/paginas/`.
  Cada interfaz es el frontmatter de su `.md`, con los mismos nombres. Si
  cambias un campo aquí, cámbialo también en `PaginasService` y en
  `public/backoffice/config.yml`.

  Los campos marcados como «texto con formato» admiten `**negrita**` y
  `[enlace](destino)` (ver `core/texto-rico.ts`).
*/

/** Un título con su explicación: tarjetas, pasos e ideas. */
export interface Bloque {
  titulo: string;
  texto: string;
}

export interface Enlace {
  titulo: string;
  url: string;
}

/** Los iconos los dibuja la portada; el contenido solo elige cuál. */
export type IconoModalidad = 'radio' | 'internet';

export interface Modalidad extends Bloque {
  icono: IconoModalidad | '';
  url: string;
}

export interface PaginaPortada {
  titulo: string;
  intro: string;
  botonInscripcion: string;
  botonConocenos: string;
  noticias: { titulo: string };
  inscripciones: Bloque & { etiqueta: string; puntos: string[]; boton: string };
  joti: Bloque & { fechas: string; modalidades: Modalidad[]; enlace: string };
  ramas: Bloque & { enlace: string };
  llamada: Bloque & { boton: string };
}

/** Los iconos los dibuja Conócenos; el contenido solo elige cuál. */
export type IconoMetodo = 'hacer' | 'equipos' | 'naturaleza' | 'valores';

export interface IdeaMetodo extends Bloque {
  icono: IconoMetodo | '';
}

export interface PaginaConocenos {
  titulo: string;
  intro: string;
  metodo: Bloque & { ideas: IdeaMetodo[] };
  grupo: {
    titulo: string;
    asociacion: Bloque;
    reuniones: Bloque & { enlace: string };
    historia: Bloque;
    kraal: Bloque;
  };
  siguiente: { titulo: string; ramas: Bloque; preinscripcion: Bloque };
}

export interface PaginaContacto {
  titulo: string;
  /** Texto con formato. */
  intro: string;
  datos: {
    direccion: { titulo: string; lineas: string[] };
    correo: { titulo: string };
    reuniones: { titulo: string };
  };
  mapa: { titulo: string; enlace: string };
  necesidades: {
    titulo: string;
    /** La respuesta es texto con formato. */
    casos: { pregunta: string; respuesta: string }[];
  };
}

/**
 * Solo los textos que rodean al formulario. Las etiquetas, las ayudas y los
 * errores de los campos van con el formulario, en la página.
 */
export interface PaginaPreinscripcion {
  etiqueta: string;
  titulo: string;
  /** Texto con formato. */
  intro: string;
  pasos: { titulo: string; lista: Bloque[]; nota: string };
}

export interface PaginaJoti {
  fechas: string;
  titulo: string;
  intro: string;
  /** Cada párrafo es texto con formato. */
  apartados: { titulo: string; parrafos: string[] }[];
  cierre: Bloque & { enlaces: Enlace[]; boton: string };
}

export const SLUGS_LEGALES = ['aviso-legal', 'privacidad', 'cookies', 'accesibilidad'] as const;

export type SlugLegal = (typeof SLUGS_LEGALES)[number];

export interface PaginaLegal {
  titulo: string;
  /** Texto con formato. */
  texto: string;
}
