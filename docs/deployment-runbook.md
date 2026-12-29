# BE-FE-520: despliegue de referencia

Para el piloto, partir de la [composición efectiva RC15](project/RC15_OPERATIONS.md).
Los ejemplos BE-FE-520 y el [corte RC14](project/RC14_OPERATIONS.md) son
referencias históricas, no instrucciones listas para producción.

## Operacion supervisada #201

La [política de AGENTS.md](../AGENTS.md) y la
[decisión #201](https://github.com/fhamann79/hfpos/issues/201#issuecomment-7596297017)
rigen el ciclo. [RC15](project/RC15_OPERATIONS.md) acredita el siguiente
orden para un corte solo backend; usarlo como referencia, no como receta
universal.

1. **Preparar desde el inicio.** Acreditar el delta de imágenes, esquema,
   writers, redes, config y permisos contra la combinación desplegada.
   Fijar candidatos, retorno y alcance en un runbook específico. Ensayar la
   continuidad y los STOP proporcionalmente con datos sintéticos; vincular
   evidencia vigente por control, sin repetir suites aceptadas.
2. **Un acceso supervisado.** En Windows, preferir Git Bash y el OpenSSH
   de Git para el agente, la carga de la clave y las conexiones. Verificar
   la huella del servidor contra la referencia privada antes de autenticar.
   Usar `StrictHostKeyChecking=yes` y `ForwardAgent=no` en cada conexión.
   Mantener una sesión tmux con Fernando conectado y usar SSH directo para
   enviar comandos secuenciales y consultar marcadores delimitados.

   - Desde el contexto local de Codex que ejecutará SSH, iniciar en primer
     plano `ssh-agent -D -t 3600 -a "$SOCKET"` y mantener vivo ese proceso.
     Elegir una ruta nueva en un directorio privado, exclusiva del intento.
     Acortar la duración a la ventana autorizada si es menor. Registrar en
     privado el proceso y la ruta, sin copiar claves ni credenciales.
   - En cada llamada de Git Bash, exportar `SSH_AUTH_SOCK` con esa misma ruta.
     Antes de cargar la clave, comprobar con `ssh-add -l` desde Codex que el
     agente responde sin identidades. Un error de conexión es STOP.
   - Abrir Git Bash visible con el mismo socket. Fernando introduce allí
     la frase de la clave con `ssh-add -t 3600 "$CLAVE"` o el límite menor
     acordado. Comprobar desde Codex que el agente devuelve únicamente la
     identidad esperada y que SSH autentica con `BatchMode=yes`. Fernando
     introduce sudo en su terminal. Mantener la sesión adjunta y verificarla
     antes de cada mutación. Reutilizar la autenticación solo para ese corte.
   - **Recuperación de `Bad file descriptor` (RC16).** Detener el avance y
     conciliar el estado remoto antes de reintentar. Cerrar solo los recursos
     del intento afectado. Crear el agente desde el contexto de ejecución de
     Codex y compartir su socket con la terminal visible para cargar la clave.
     Verificar la respuesta desde Codex antes y después de la carga. El agente
     iniciado dentro de la terminal externa había fallado desde Codex.
     Una desconexión o un resultado incierto exige reconciliar el estado
     antes de continuar. Nunca repetir un migrador por un fallo de conexión.
3. **Preflight real sin interrupción.** Validar versión, digests, IDs,
   Compose efectivo, red/guard, salud, sesiones, colas, historial EF y
   respaldo. Solo recopilar campos necesarios, no volcar entornos ni
   respuestas con datos reales. Reusar el respaldo vigente únicamente si
   coincide con los requisitos de coherencia, verificación externa y RPO
   del delta. Acreditar margen hasta el próximo respaldo y el límite de
   recuperación; mantener el mismo flock, sin reacquirirlo anidadamente.
4. **Contener y aplicar el delta.** Cuando corresponda, acreditar apertura
   previa, cierre y reapertura desde los mismos observadores IPv4/IPv6
   independientes (Globalping en RC15), con SSH positivo. No sustituirlo
   por un fallo IPv6 local. Drenar conexiones aceptadas y comprobar de
   nuevo writers, colas, reintentos y vencimientos con reloj de la base.
   Proteger la ventana privada hasta el gate y reservar margen de parada.
   Actualizar solo servicios afectados por referencias inmutables. Sin
   salto de esquema, no lanzar EF. En otros cortes, aplicar las barreras
   y el intento único autorizado exigidos por el cambio.
5. **Verificar y decidir.** Salud, identidad y lecturas autorizadas con
   TLS de origen, sin emisiones ni correos reales de prueba. Confirmar
   explícitamente si se autoriza reabrir; retirar solo el guard temporal
   del intento y comprobar HTTPS/SSH duales. En error, STOP y conciliar
   recibos, estado del lock, digest, EF y efectos antes de decidir retorno
   o recontención. No restaurar ni reintentar automáticamente.
6. **Cerrar custodia.** Registrar tiempo/evidencia por fase sin secretos,
   verificar guard permanente y tareas de respaldo, liberar el flock y
   cerrar shell privilegiado, tmux y SSH; retirar identidades/agente
   temporales. Confirmar la salida de SSH, detener solo el agente del intento
   y retirar su socket residual tras comprobar que pertenece a ese proceso.
   Conservar en custodia privada rutas/configuración reales,
   recibos completos y material de recuperación. No versionar trazas
   crudas, secretos, certificados, tokens ni snapshots.

Artefactos y ensayos sinteticos: R3. Desplegar, migrar o restaurar un entorno real:
R4, bajo control humano y con autorizacion especifica. Codex puede ejecutar
como operador delegado y supervisado solo en los terminos de AGENTS.md; no
puede actuar de forma autonoma. Este runbook no autoriza ninguna ejecucion.
Continuacion DEV-531 NO-R4: [RC/piloto cohost](pilot-hosting-runbook.md), base main d993.
Contabo US East/Compose cohost preferidos, dominio y contrato/coste final pendientes.
Requiere aprobacion explicita, entorno confirmado, ventana de cambio, backups
verificados y plan de rollback/restore. No hay migracion nueva en BE-FE-520.

## Topologia single-host

TLS externo -> web non-root (8443) -> Angular estatico + `/api/*`, `/health/*`
al backend non-root HTTP 8080 -> PostgreSQL externo autorizado.
El backend no publica puerto al host. La red privada usa subnet/IP del proxy
explicitas; no significa que Docker provea aislamiento de un operador del host.
Compose BASE NO crea PostgreSQL, migra, inicializa usuarios ni despliega solo.
Overlay opcional PG16 privado para cohost: no puerto host, bind persistente requerido,
password admin externo y red internal de backend/migrations/PG, nunca web.
No inicia schema/roles app; preflight R4 separa admin, migrator y runtime no-superuser.
`migrations` tiene profile separado; `compose up` normal no lo ejecuta.

Imágenes: backend, web, migrations. Bases fijadas por digest verificado; actualizar
estos pins mediante un ticket/revision, no asumir que un pin permanece seguro.
Node 24 compila Angular 21 con `npm ci`; runtime nginx unprivileged, no `ng serve`.
.NET SDK solo en build/migrations; backend runtime ASP.NET, sin herramientas EF.
RC6 conserva ASP.NET 8; ver [transicion a .NET 10](dev-532-dotnet10-lts.md)
para el candidato posterior a RC6. No intercambiar sus imagenes ni pines.
Imagen de migracion incluye fuentes necesarias pero no User Secrets, certificados,
dumps ni claves. `.dockerignore` excluye artefactos locales y el directorio no
versionado `frontend/pos-frontend/backend/`.

Produccion usa imagenes `vX.Y.Z` o `vX.Y.Z-rc.N` + digest confirmado, o `sha-<commit>` + digest.
Registrar tres digests, SHA, lista EF, configuracion no secreta y ventana por release.
El workflow publica GHCR con SBOM/provenance al crear un tag humano; NO despliega,
no tiene credenciales cloud/SSH/Production y no publica desde PRs.
Un release tag stable/RC (sin leading zeros, N>=1) DEBE apuntar a un commit ya
contenido en `main`; ancestry inline precede al helper del checkout. PR/main no publish.
El workflow rechaza tags sobre commits no integrados antes de habilitar
`packages: write` en el job de publicacion.

## Pre-deploy humano

1. Confirmar destino, aprobacion R4, tag/commit/digests, CI verde y compatibilidad de schema.
2. Revisar `dotnet ef migrations list` usando artefacto de esa release. Nunca EF Down automatico.
3. Backup PostgreSQL + verify + snapshot keyring; almacenamiento cifrado/ACL restrictiva.
4. Revisar `production-configuration.md`: secretos runtime en secret store, hosts,
   issuer/audience, keyring existente RW con ApplicationName estable, bootstrap deshabilitado.
5. Preparar keyring montado con propietario UID/GID 1654, permisos solo servicio;
   TLS externo `certificate.pem` / `private.key` legible exclusivamente por web UID 101.
   No usar certificados smoke en Production. No incluir secrets en ARG/layers/labels.
6. Confirmar subnet no solapada, IP del proxy confiable y TLS. En cloud/Kubernetes
   adaptar allowlist a topologia real; nunca wildcard/trust-all ni automatic forwarded headers.
7. Confirmar estado SRI: gated por default; cualquier habilitacion real es decision humana separada.
   En rehearsal de restore, aplicar quiescence y deny-egress del runbook DR ANTES
   del arranque, incluyendo SRI TEST/SMTP; el flag de Production no los bloquea.
8. Confirmar rollback/restore, controlar escrituras/trafico antes de migrar.

## Comandos de referencia (NO ejecucion autonoma)

Estos comandos BASE son el contrato legacy preservado, NO el target piloto
DEV-531. Para el target usar BASE+PG cohost o BASE+MIGRATOR externo y sus contratos
nuevos/validador de [RC/cohost](pilot-hosting-runbook.md). Sin overlay, migrator
hereda la conexion runtime; no afirmar separacion de roles ni elevar app para DDL.

Usar copia externa de `.env.production.example`, completar valores en infraestructura
autorizada. `compose config` completo muestra secretos: no imprimir ni adjuntar;
usar `config --quiet`. Variables criticas vacias rechazan arranque del ejemplo.

```sh
docker compose --env-file /secure/.env.production -f deploy/compose/compose.production.example.yml config --quiet
# SOLO despues de aprobacion, backup/keyring verificados y trafico controlado:
HFPOS_MIGRATION_APPROVED=YES docker compose --env-file /secure/.env.production -f deploy/compose/compose.production.example.yml --profile migration run --rm migrations
docker compose --env-file /secure/.env.production -f deploy/compose/compose.production.example.yml up -d backend
# Verificar readiness, luego habilitar/switch web y smoke:
docker compose --env-file /secure/.env.production -f deploy/compose/compose.production.example.yml up -d web
```

`apply-migrations.sh` rechaza falta de aprobacion antes de conectar; muestra solo
ambiente/release/lista EF y suprime salida potencialmente sensible de EF ante error.
Investigar fallos en entorno seguro; no reenviar logs crudos. Nunca se ejecuta desde
backend ni automaticamente en compose Production. Migracion CI usa solo DB efimera.

Filesystem read-only, cap_drop ALL, no-new-privileges, tmpfs /tmp y keyring persistente;
sin socket Docker, privileged, host network/PID/IPC. Runtime puede salir a DB/OTLP/SRI
segun politica de red del hosting, no incluidos como health dependencies adicionales.
SIGTERM: readiness deja de aceptar, requests disponen de 30 s (5..120 configurable);
gracia compose 40 s. Si cambia timeout, aumentar stop_grace_period por encima del limite.

## Proxy y cache

El edge directo TLS SETEA Host, XFF=remote_addr, XFP=https; ignora XFP/XFF arbitrarios
del navegador. Authorization solo viaja al backend interno API. No confiar otro LB
delante sin adaptar y validar topologia. HSTS API lo controla backend (30 dias,
sin preload/subdomains); edge no impone una politica conflictiva. Static agrega
nosniff/DENY/no-referrer, sin CSP nueva agresiva.
`index.html` no-cache/must-revalidate; assets con hash immutable; assets inexistentes
404; SPA deep links fallback index; API/health nunca fallback ni cache. Login conserva
no-store backend. Health publico HTTPS; HTTP interno solo bypass exacto live/ready,
ningun otro endpoint evade HTTPS. API no enruta a terceros.

## Post-deploy

Comprobar live/ready, logs correlacionados/release, pipeline OTLP si habilitado,
login platform/tenant humano, operaciones focalizadas, 5xx/latencia y reinicios.
Solo entonces habilitar trafico. No automatizar operaciones comerciales reales/SRI.

## Rollback

A: falla app, schema compatible -> anterior imagen/digest y config compatible.
B: migracion aplicada, anterior app incompatible -> NO rollback ciego; preferir
forward fix; restore autorizado solo tras evaluar perdida de escrituras.
C: corrupcion/perdida DB -> `disaster-recovery.md`, NUEVA DB vacia, autorizacion R4.
Nunca automatizar `database update <old migration>`/EF Down ni borrar datos.

## Smoke humano simple (solo sintetico)

Docker Desktop funcionando. Windows PowerShell 5.1 es suficiente; no requiere
PowerShell 7, WSL manual, OpenSSL local ni PostgreSQL local. En PowerShell:

```powershell
# Usar el checkout exacto aprobado del candidato; no cambiar main ni inferir un tag.
Set-ExecutionPolicy -Scope Process Bypass
& .\scripts\ops\start-deployment-smoke.ps1
# Alternativa opcional si ya tienes PowerShell 7:
# pwsh -File scripts/ops/start-deployment-smoke.ps1
```

El script crea TLS localhost de un dia, JWT/passwords aleatorios, DB/keyring/backup
efimeros; build/migracion aprobada SOLO smoke; imprime MIGRATION PASS, BACKEND READY,
WEB PASS, API PROXY PASS, INTEGRATED SYNTHETIC PILOT PASS, BACKUP VERIFY PASS,
RESTORE PASS, KEYRING PASS y TRUE RECOVERY ... SOURCE INTACT PASS.
Abrir `https://localhost:8444/platform/login`, aceptar SOLO ese certificado sintetico,
usuario `smoke-platform`, password generado en archivo ignorado
`deploy/compose/smoke-runtime/smoke.env` (`SMOKE_PLATFORM_PASSWORD`). Ver lista tenants.
No requiere User Secrets/DB/certificados Development. Si falla, limpia automaticamente.
CI usa `-Cleanup`, no conserva credenciales ni publica dumps/keys como artifacts.

```powershell
& .\scripts\ops\stop-deployment-smoke.ps1
# Alternativa opcional con PowerShell 7:
# pwsh -File scripts/ops/stop-deployment-smoke.ps1
```

Limpia solamente proyecto `hfpos-dev531-<hash-del-worktree>`, volumenes/red y runtime temporal.
No borra otros contenedores ni backups externos. Si cleanup Docker falla, conserva
runtime para reintento, nunca declara limpieza exitosa. Requiere puertos 8084/8444
y 8085/8445 y subnet 172.30.153.0/24 disponibles. Windows fija contexto
`desktop-linux` y verifica el named pipe local; Linux CI usa `default`.
No reutiliza `hfpos-520-smoke`, tags locales legacy ni recursos ajenos.
El restore es visible en `https://localhost:8445`; el origen sigue en 8444.
No es plantilla ejecutable para Production. La imagen test-only `pilot-proof`
no se publica por el workflow de release.

Para decisiones/gates del candidato y piloto, ver [DEV-531 readiness](release-pilot-readiness.md).

## Exclusion de respaldo online DEV-531

Antes de activar auto-v2, preparar el contrato de mantenimiento compartido descrito
en [respaldo online](hourly-backup-recovery.md#exclusion-de-mantenimiento): conservar
el inode de `/run/lock/hf-one-manual-backup.lock` root0600 y mantener flock exclusivo
durante toda ventana humana de despliegue/migracion/corte de writers/restore que
compita con backups. Comparar schema despues NO sustituye exclusion mutua. No es
un framework global ni autorizacion R4; si el flujo no mantiene el lock, STOP.
