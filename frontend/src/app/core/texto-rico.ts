/*
  El poco formato que admiten los textos de las páginas: `**negrita**` y
  `[enlace](/ruta)`. Se convierte en trozos que pinta `shared/ui/texto-rico`,
  sin generar HTML: así los enlaces internos siguen usando el router y no hay
  nada que sanear. Cualquier otra cosa se muestra tal cual.
*/

export type Trozo =
  | { tipo: 'texto' | 'negrita'; texto: string }
  | { tipo: 'interno'; texto: string; ruta: string; ancla?: string }
  | { tipo: 'externo'; texto: string; url: string };

const MARCAS = /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

function enlace(texto: string, destino: string): Trozo {
  // «//otra.web» no es una ruta de esta web.
  if (destino.startsWith('/') && !destino.startsWith('//')) {
    const [ruta, ancla] = destino.split('#');
    return { tipo: 'interno', texto, ruta, ancla };
  }
  if (/^(https:\/\/|mailto:)/.test(destino)) {
    return { tipo: 'externo', texto, url: destino };
  }
  // Un destino que no se reconoce se queda en texto, sin enlace.
  return { tipo: 'texto', texto };
}

export function trocear(origen: string): Trozo[] {
  const trozos: Trozo[] = [];
  let desde = 0;
  for (const marca of origen.matchAll(MARCAS)) {
    const [completa, negrita, texto, destino] = marca;
    if (marca.index > desde) {
      trozos.push({ tipo: 'texto', texto: origen.slice(desde, marca.index) });
    }
    trozos.push(negrita ? { tipo: 'negrita', texto: negrita } : enlace(texto, destino));
    desde = marca.index + completa.length;
  }
  if (desde < origen.length) trozos.push({ tipo: 'texto', texto: origen.slice(desde) });
  return trozos;
}
