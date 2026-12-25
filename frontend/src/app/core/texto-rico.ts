/*
  El poco formato que admiten los textos de las páginas: `**negrita**` y
  `[enlace](destino)`. El destino puede ser una ruta de la web, un fichero de
  `public/`, `https://…` o `mailto:…`. Se convierte en trozos que pinta `shared/ui/texto-rico`,
  sin generar HTML: así los enlaces internos siguen usando el router y no hay
  nada que sanear. Cualquier otra cosa se muestra tal cual.
*/

export type Trozo =
  | { tipo: 'texto' | 'negrita'; texto: string }
  | { tipo: 'interno'; texto: string; ruta: string }
  | { tipo: 'directo' | 'externo'; texto: string; url: string };

// El destino puede llevar paréntesis si van en pareja: «/documentos/ficha(1).pdf».
const MARCAS = /\*\*(.+?)\*\*|\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g;

function enlace(texto: string, destino: string): Trozo {
  // «//otra.web» y «/\otra.web» no son rutas de esta web.
  if (/^\/(?![/\\])/.test(destino)) {
    // Con «?» o «#», o si es un fichero de public/ (un PDF…), no es una ruta
    // que sepa abrir el router: va como enlace normal.
    return /[?#]|\.[a-z0-9]+$/i.test(destino)
      ? { tipo: 'directo', texto, url: destino }
      : { tipo: 'interno', texto, ruta: destino };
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
