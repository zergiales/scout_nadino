import { Injectable, Signal, signal } from '@angular/core';

import { ANYO_FUNDACION, HORARIO_REUNIONES } from '../grupo';
import {
  Bloque,
  IconoMetodo,
  IconoModalidad,
  PaginaConocenos,
  PaginaContacto,
  PaginaJoti,
  PaginaLegal,
  PaginaPortada,
  PaginaPreinscripcion,
  SlugLegal,
} from '../models/pagina';
import { Frontmatter, leerColeccion, lista, objeto, objetos, texto } from './contenido';

/*
  Datos confirmados del grupo que se pueden citar en un texto como {horario} o
  {anyoFundacion}: así siguen cambiándose solo en `core/grupo.ts`.
*/
const DATOS_DEL_GRUPO: Record<string, string> = {
  anyoFundacion: String(ANYO_FUNDACION),
  horario: HORARIO_REUNIONES,
};

/** Un texto de página, con los datos del grupo ya puestos. */
function frase(valor: unknown): string {
  return texto(valor).replace(/\{(\w+)\}/g, (marca, nombre: string) =>
    Object.hasOwn(DATOS_DEL_GRUPO, nombre) ? DATOS_DEL_GRUPO[nombre] : marca,
  );
}

function frases(valor: unknown): string[] {
  return lista(valor).map(frase);
}

function bloque(valor: unknown): Bloque {
  const datos = objeto(valor);
  return { titulo: frase(datos['titulo']), texto: frase(datos['texto']) };
}

function unoDe<T extends string>(opciones: readonly T[], valor: unknown): T | '' {
  return opciones.find((opcion) => opcion === valor) ?? '';
}

function portada(datos: Frontmatter): PaginaPortada {
  const inscripciones = objeto(datos['inscripciones']);
  const joti = objeto(datos['joti']);
  const ramas = objeto(datos['ramas']);
  const llamada = objeto(datos['llamada']);
  return {
    titulo: frase(datos['titulo']),
    intro: frase(datos['intro']),
    botonInscripcion: frase(datos['botonInscripcion']),
    botonConocenos: frase(datos['botonConocenos']),
    noticias: { titulo: frase(objeto(datos['noticias'])['titulo']) },
    inscripciones: {
      ...bloque(inscripciones),
      etiqueta: frase(inscripciones['etiqueta']),
      puntos: frases(inscripciones['puntos']),
      boton: frase(inscripciones['boton']),
    },
    joti: {
      ...bloque(joti),
      fechas: frase(joti['fechas']),
      modalidades: objetos(joti['modalidades']).map((m) => ({
        ...bloque(m),
        icono: unoDe<IconoModalidad>(['radio', 'internet'], m['icono']),
        url: texto(m['url']),
      })),
      enlace: frase(joti['enlace']),
    },
    ramas: { ...bloque(ramas), enlace: frase(ramas['enlace']) },
    llamada: { ...bloque(llamada), boton: frase(llamada['boton']) },
  };
}

function conocenos(datos: Frontmatter): PaginaConocenos {
  const metodo = objeto(datos['metodo']);
  const grupo = objeto(datos['grupo']);
  const reuniones = objeto(grupo['reuniones']);
  const siguiente = objeto(datos['siguiente']);
  return {
    titulo: frase(datos['titulo']),
    intro: frase(datos['intro']),
    metodo: {
      ...bloque(metodo),
      ideas: objetos(metodo['ideas']).map((idea) => ({
        ...bloque(idea),
        icono: unoDe<IconoMetodo>(['hacer', 'equipos', 'naturaleza', 'valores'], idea['icono']),
      })),
    },
    grupo: {
      titulo: frase(grupo['titulo']),
      asociacion: bloque(grupo['asociacion']),
      reuniones: { ...bloque(reuniones), enlace: frase(reuniones['enlace']) },
      historia: bloque(grupo['historia']),
      kraal: bloque(grupo['kraal']),
    },
    siguiente: {
      titulo: frase(siguiente['titulo']),
      ramas: bloque(siguiente['ramas']),
      preinscripcion: bloque(siguiente['preinscripcion']),
    },
  };
}

function contacto(datos: Frontmatter): PaginaContacto {
  const tarjetas = objeto(datos['datos']);
  const direccion = objeto(tarjetas['direccion']);
  const mapa = objeto(datos['mapa']);
  const necesidades = objeto(datos['necesidades']);
  return {
    titulo: frase(datos['titulo']),
    intro: frase(datos['intro']),
    datos: {
      direccion: { titulo: frase(direccion['titulo']), lineas: frases(direccion['lineas']) },
      correo: { titulo: frase(objeto(tarjetas['correo'])['titulo']) },
      reuniones: { titulo: frase(objeto(tarjetas['reuniones'])['titulo']) },
    },
    mapa: { titulo: frase(mapa['titulo']), enlace: frase(mapa['enlace']) },
    necesidades: {
      titulo: frase(necesidades['titulo']),
      casos: objetos(necesidades['casos']).map((caso) => ({
        pregunta: frase(caso['pregunta']),
        respuesta: frase(caso['respuesta']),
      })),
    },
  };
}

function preinscripcion(datos: Frontmatter): PaginaPreinscripcion {
  const pasos = objeto(datos['pasos']);
  return {
    etiqueta: frase(datos['etiqueta']),
    titulo: frase(datos['titulo']),
    intro: frase(datos['intro']),
    pasos: {
      titulo: frase(pasos['titulo']),
      lista: objetos(pasos['lista']).map(bloque),
      nota: frase(pasos['nota']),
    },
  };
}

function joti(datos: Frontmatter): PaginaJoti {
  const cierre = objeto(datos['cierre']);
  return {
    fechas: frase(datos['fechas']),
    titulo: frase(datos['titulo']),
    intro: frase(datos['intro']),
    apartados: objetos(datos['apartados']).map((apartado) => ({
      titulo: frase(apartado['titulo']),
      parrafos: frases(apartado['parrafos']),
    })),
    cierre: {
      ...bloque(cierre),
      enlaces: objetos(cierre['enlaces']).map((enlace) => ({
        titulo: frase(enlace['titulo']),
        url: texto(enlace['url']),
      })),
      boton: frase(cierre['boton']),
    },
  };
}

/**
 * Los textos de las páginas fijas, de `src/content/paginas/*.md`: un fichero
 * por página y todo en el frontmatter (el cuerpo no se usa). Los ficheros van
 * en esa carpeta para que su ruta (`/paginas/…`) no tape ninguna página.
 */
@Injectable({ providedIn: 'root' })
export class PaginasService {
  private readonly ficheros = leerColeccion('paginas');

  private datos(slug: string): Frontmatter {
    return this.ficheros.find((fichero) => fichero.slug === slug)?.datos ?? {};
  }

  private pagina<T>(slug: string, leer: (datos: Frontmatter) => T): Signal<T> {
    return signal(leer(this.datos(slug))).asReadonly();
  }

  readonly portada = this.pagina('portada', portada);
  readonly conocenos = this.pagina('conocenos', conocenos);
  readonly contacto = this.pagina('contacto', contacto);
  readonly preinscripcion = this.pagina('preinscripcion', preinscripcion);
  readonly joti2026 = this.pagina('joti-2026', joti);

  legal(slug: SlugLegal): Signal<PaginaLegal> {
    return this.pagina(slug, (datos) => ({
      titulo: frase(datos['titulo']),
      texto: frase(datos['texto']),
    }));
  }
}
