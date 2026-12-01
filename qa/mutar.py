import sys, glob, os, yaml
caso = sys.argv[1]
os.chdir('frontend')
C = 'src/content/'
def borra(p):
    for f in glob.glob(C + p): os.remove(f)
def leer(n):
    t = open(C + 'paginas/%s.md' % n, encoding='utf-8').read().split('---\n')
    return yaml.safe_load(t[1])
def guardar(n, d):
    open(C + 'paginas/%s.md' % n, 'w', encoding='utf-8').write('---\n' + yaml.safe_dump(d, allow_unicode=True, sort_keys=False) + '---\n')
def pon(n, ruta, v):
    d = leer(n); x = d
    for k in ruta[:-1]: x = x[k]
    if v is None: del x[ruta[-1]]
    else: x[ruta[-1]] = v
    guardar(n, d)
LISTAS = [('portada', ['inscripciones', 'puntos']), ('portada', ['joti', 'modalidades']), ('conocenos', ['metodo', 'ideas']),
          ('contacto', ['datos', 'direccion', 'lineas']), ('contacto', ['necesidades', 'casos']), ('preinscripcion', ['pasos', 'lista']),
          ('joti-2026', ['apartados']), ('joti-2026', ['cierre', 'enlaces'])]
ENLACES = ('Texto **nuevo**: "comillas", [pdf](/documentos/autorizacion-generica.pdf), [rama](/ramas#lobatos), '
           '[correo](mailto:a@example.org), [web](https://example.org/x?y=1#z) y [pagina](/documentos).')
if caso == 'sin-evento-joti': borra('eventos/*joti*.md')
elif caso == 'sin-album': borra('albumes/*.md')
elif caso == 'sin-documento': borra('documentos/*.md')
elif caso == 'sin-documento-ni-pdf': borra('documentos/*.md'); os.remove('public/documentos/autorizacion-generica.pdf')
elif caso == 'sin-nada':
    for c in ('eventos', 'albumes', 'documentos', 'noticias'): borra(c + '/*.md')
elif caso == 'listas-vacias':
    for n, r in LISTAS: pon(n, r, [])
elif caso == 'listas-ausentes':
    for n, r in LISTAS: pon(n, r, None)
elif caso == 'parrafos-vacios':
    d = leer('joti-2026')
    for a in d['apartados']: a['parrafos'] = []
    guardar('joti-2026', d)
elif caso == 'entradillas':
    for n in ('portada', 'conocenos', 'joti-2026'): pon(n, ['intro'], 'Entradilla completamente reescrita desde el backoffice.')
    pon('preinscripcion', ['intro'], 'Otra entradilla, sin formato.')
    pon('contacto', ['intro'], ENLACES)
elif caso == 'roto-pdf': pon('contacto', ['intro'], '[x](/documentos/no-existe.pdf)')
elif caso == 'roto-ruta': pon('contacto', ['intro'], '[x](/no-existe)')
elif caso == 'titulo-vacio': pon('contacto', ['titulo'], '')
elif caso == 'pdf-borrado-enlazado-por-md': os.remove('public/documentos/autorizacion-generica.pdf')
elif caso in ('fichero-espacio-%20', 'fichero-parentesis', 'fichero-tilde', 'fichero-tilde-codificada'):
    nombre, destino = {'fichero-espacio-%20': ('ficha salud.pdf', 'ficha%20salud.pdf'),
                       'fichero-parentesis': ('ficha(1).pdf', 'ficha(1).pdf'),
                       'fichero-tilde': ('autorización.pdf', 'autorización.pdf'),
                       'fichero-tilde-codificada': ('autorización.pdf', 'autorizaci%C3%B3n.pdf')}[caso]
    open('public/documentos/' + nombre, 'wb').write(b'%PDF-1.4\n')
    pon('contacto', ['intro'], '[x](/documentos/%s)' % destino)
elif caso != 'base': sys.exit('caso desconocido')
