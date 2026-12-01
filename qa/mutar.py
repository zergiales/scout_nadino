import sys, pathlib, re

def cambia(f, viejo, nuevo, veces=1):
    p = pathlib.Path(f)
    s = p.read_text()
    assert viejo in s, f'mutacion no aplicable: {viejo!r} en {f}'
    p.write_text(s.replace(viejo, nuevo) if veces == 0 else s.replace(viejo, nuevo, veces))

C = 'despliegue/compose.prod.yaml'
F = 'despliegue/Caddyfile'
m = sys.argv[1]
if m == 'sin-wasm':
    cambia(F, "'self' 'wasm-unsafe-eval' https", "'self' https")
elif m == 'sin-pdf':
    cambia(F, ' https://unpkg.com/pdfjs-dist@6.4.299/', '')
elif m == 'sin-detector':
    cambia(F, ' https://unpkg.com/wasm-feature-detect@%5E1.2.11', '')
elif m == 'unpkg-entero':
    cambia(F, 'https://unpkg.com/turndown@7.2.4/;', 'https://unpkg.com/turndown@7.2.4/ https://unpkg.com;')
elif m == 'sin-corte-chunked':
    cambia(F, '\trequest_body {\n\t\tmax_size 16KiB\n\t}\n', '')
elif m == 'con-usuario':
    cambia('backend/auth-service/src/main/java/es/scoutsnadino/auth/AuthServiceApplication.java',
           '@SpringBootApplication(exclude = UserDetailsServiceAutoConfiguration.class)', '@SpringBootApplication')
elif m == 'superusuario':
    cambia(C, 'SPRING_DATASOURCE_USERNAME: nadino', 'SPRING_DATASOURCE_USERNAME: postgres')
    cambia(C, '      - source: clave_auth\n', '      - source: clave_postgres\n')
elif m == 'sin-memoria':
    cambia(C, '    mem_limit: 128m\n', '')
elif m == 'sin-solo-lectura':
    cambia(C, '\n    read_only: true\n', '\n', 0)
elif m == 'sin-endurecimiento':
    cambia(C, '  security_opt:\n    - no-new-privileges:true\n  cap_drop:\n    - ALL\n', '')
elif m == 'web-ve-auth':
    cambia(C, '    networks:\n      - web\n\n  auth-service:', '    networks:\n      - web\n      - extra\n\n  auth-service:')
    cambia(C, '      - frontal\n      - datos\n', '      - frontal\n      - datos\n      - extra\n')
    cambia(C, '  datos:\n    internal: true\n', '  datos:\n    internal: true\n  extra:\n    internal: true\n')
elif m == 'sin-persistencia':
    cambia(C, '      - datos-postgres:/var/lib/postgresql\n', '')
    cambia(C, '    shm_size: 128mb\n', '    shm_size: 128mb\n    tmpfs:\n      - /var/lib/postgresql\n')
elif m == 'sin-assets':
    cambia(F, '\thandle {\n', '\thandle /assets/* {\n\t\trespond 404\n\t}\n\n\thandle {\n')
else:
    raise SystemExit('mutacion desconocida')
print('aplicada', m)
