import sys, pathlib

def cambia(f, viejo, nuevo, veces=1):
    p = pathlib.Path('despliegue') / f
    s = p.read_text()
    assert s.count(viejo) >= 1, f'mutacion no aplicable: {viejo!r} en {f}'
    p.write_text(s.replace(viejo, nuevo) if veces == 0 else s.replace(viejo, nuevo, veces))

C = 'compose.prod.yaml'
m = sys.argv[1]
if m == 'sin-solo-lectura':
    cambia(C, '    read_only: true\n', '', 0)
elif m == 'sin-endurecimiento':
    cambia(C, '  security_opt:\n    - no-new-privileges:true\n  cap_drop:\n    - ALL\n', '')
elif m == 'web-ve-auth':
    # red interna extra compartida por web y auth-service
    cambia(C, '    networks:\n      - web\n\n  auth-service:', '    networks:\n      - web\n      - extra\n\n  auth-service:')
    cambia(C, '      - frontal\n      - datos\n', '      - frontal\n      - datos\n      - extra\n')
    cambia(C, '  datos:\n    internal: true\n', '  datos:\n    internal: true\n  extra:\n    internal: true\n')
elif m == 'postgres-publica':
    cambia(C, "    user: '999:999'\n", "    user: '999:999'\n    ports:\n      - '5432:5432'\n")
elif m == 'sin-persistencia':
    cambia(C, '    volumes:\n      - datos-postgres:/var/lib/postgresql\n', '    tmpfs:\n      - /var/lib/postgresql\n')
elif m == 'web-root':
    cambia(C, "    image: ${WEB_IMAGE:?Define WEB_IMAGE en .env}\n    user: '10001:10001'", "    image: ${WEB_IMAGE:?Define WEB_IMAGE en .env}\n    user: '0:0'")
elif m == 'clave-en-entorno':
    cambia(C, '      POSTGRES_PASSWORD_FILE: /run/secrets/clave_postgres\n', '      POSTGRES_PASSWORD: ${CLAVE}\n')
    p = pathlib.Path('despliegue/.env')
    import subprocess, os
    clave = subprocess.check_output(['sudo', 'cat', os.environ['RUNNER_TEMP'] + '/nadino/secretos/clave_postgres'], text=True).strip()
    p.write_text(p.read_text() + f'\nCLAVE={clave}\n')
elif m == 'caddy-depende':
    cambia(C, "    user: '10001:10001'\n    # No se usa", "    depends_on:\n      - auth-service\n    user: '10001:10001'\n    # No se usa")
elif m == 'web-con-salida':
    cambia(C, '    networks:\n      - web\n\n  auth-service:', '    networks:\n      - web\n      - frontal\n\n  auth-service:')
elif m == 'sin-assets':
    cambia('Caddyfile', '\thandle {\n', '\thandle /assets/* {\n\t\trespond 404\n\t}\n\n\thandle {\n')
elif m == 'csp-estricta':
    cambia('Caddyfile', "script-src 'self' 'unsafe-inline';", "script-src 'self';")
elif m == 'mapa-bloqueado':
    cambia('Caddyfile', 'frame-src https://www.openstreetmap.org;', "frame-src 'none';")
else:
    raise SystemExit('mutacion desconocida')
print('aplicada', m)
