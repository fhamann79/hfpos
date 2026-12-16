# RC15: cierre productivo y evidencia operativa

**16 de diciembre de 2026, Ecuador.** [Acta R4](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7772894904),
[preflight y validación privada](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7772831836),
[runbook RC15 y publicación](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7751933557).
El tag `v0.1.0-rc.15` apunta a `d5821ee47328802fbdebddebc36b037f6879604a`.
El despliegue fue sólo backend. Este cierre no autoriza otra operación R4.

| Componente | Estado efectivo tras el corte | Referencia inmutable |
| --- | --- | --- |
| Backend | RC15 saludable; .NET/ASP.NET y Bcl activos 10.0.16 | `ghcr.io/fhamann79/hfpos-backend@sha256:1db3652efe94abb16b685e1374c2e5622db241eaf156649a42142534d46a2312` |
| Web | RC14, mismo contenedor e imagen | `ghcr.io/fhamann79/hfpos-web@sha256:d849ef790384504817df43704047f1bb2c3c3cf801dc27784aa0e99ec747997a` |
| PostgreSQL | 16.15 Bookworm, mismo contenedor e imagen | `postgres:16.15-bookworm@sha256:0ea6700a3b4f0ae6ce746519073558aed4d88a79d8d07622a9a644946c7319c4` |
| Migrador | RC15 publicado, no instalado ni ejecutado en el corte | `ghcr.io/fhamann79/hfpos-migrations@sha256:f947490c2a19795efef8336bf47d0b5e58e5967acf0731ff8a9d92ea1d3e1163` |

La [publicación oficial](https://github.com/fhamann79/hfpos/actions/runs/49616762648)
emitió tres imágenes, con revisión OCI, plataforma linux/amd64, SBOM y
procedencia verificados. La web RC15 no se desplegó. EF conservó 66 entradas,
huella `4d8034f82ff3a8801c1dd935a1cf0145b3c173c597bf71e9c0ada80346b79ad9`.
No se ejecutó EF, no cambió el pin del migrador y no se recargó Nginx.

## Secuencia acreditada

1. Se preparó el runbook antes del corte; se reutilizaron el
   [laboratorio y CI del parche](https://github.com/fhamann79/hfpos/pull/204#issuecomment-7744360461)
   y las barreras acreditadas de RC14. El render y dry-run por ambos
   digests seleccionaron sólo backend; el ensayo tmux/flock comprobó
   separación de gates, sesión sin cliente y liberación controlada.
2. El agente SSH temporal de Git/OpenSSH se acotó a la clave y ventana.
   La frase SSH y sudo se introdujeron en consola local, sin reenviar agente.
   La sesión privilegiada quedó en tmux supervisado. Los comandos se
   enviaron de forma directa y por fases; se capturaron sólo códigos,
   contadores y marcadores seleccionados, sin cuerpos, tokens ni entornos.
3. El preflight real confirmó IDs, digests, EF, guard, proxy, redes,
   quiescencia y margen del respaldo. Se cotejó el recibo del respaldo
   programado coherente PG+keyring cifrado y verificado fuera del VPS
   (tamaño, SHA-256 y RPO de una hora), y el mismo recibo bajo flock.
   No hizo falta otro respaldo en frío: el esquema no cambiaba y el
   retorno previsto era de imagen. El recibo completo queda en custodia privada.
4. Se cerró HTTPS dual sin afectar SSH; dos observadores Globalping
   independientes acreditaron tráfico bloqueado en el mismo origen.
   Drenaje de conexiones aceptadas y del backend. Sin trabajos fiscales
   o SMTP en curso ni nuevos writers. Se actualizó exclusivamente backend
   por digest con Compose `up ... --no-deps --no-build --pull never backend`.
5. Salud y página de login HTTP 200 vía Nginx/TLS de origen en ambas
   familias; luego login y lectura autenticada HTTP 200. Se verificaron
   EF, colas y opt-in SMTP preexistente sin cambiar su estado: ya había una
   activación por empresa, no se habilitó ni deshabilitó por el corte.
6. Tras el OK separado de Fernando, se retiró sólo el guard temporal;
   se acreditaron HTTPS, salud/login y SSH externos por IPv4 e IPv6.
   El guard permanente y timers continuaron activos, se liberó el flock y
   se cerraron sesión privilegiada y credenciales temporales. No se usó rollback
   ni se emitieron comprobantes o correos de prueba.

Ante fallo, el runbook autorizaba recontener y, tras reconciliación, volver
sólo al backend RC14
`sha256:f90a3ed9c77d8fbf2dc6bafd48acf35275b8b59c8c7902e8840f9c97f40e0015`.
Es retorno de emergencia con versión afectada, no sustituto del parche;
no implica EF ni restauración de datos.

## Tiempos, eficiencia y lecciones

Horas de Ecuador (UTC-05). Son marcas de evidencia, no telemetría continua.

| Qué se midió | Evidencia disponible | Límite de la medición |
| --- | --- | --- |
| Ventana documentada | 08:30:59 [registro de autorización R4](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7772398735) a 08:48:47 acta final: 17 min 48 s | Incluye espera y registro; no es duración exacta de preparación o ejecución. |
| Controles internos | 08:36:03 reloj PostgreSQL en preflight; 08:41:37 control de drenaje; 08:46:28 acta de validación privada | Marcas puntuales; no cronómetro por comando. |
| Indisponibilidad efectiva | Sondas iniciadas con cierre a 08:39:12 (IPv4) / 08:39:32 (IPv6) y con reapertura a 08:47:37 / 08:47:43 | Separación entre sondas: 8 min 25 s / 8 min 11 s. No hay medición continua ni duración exacta de caída. Recibos en DEV-532. |
| Intervención humana | Frase SSH, sudo, credenciales de aplicación y OK separado de reapertura | No se registraron minutos humanos ni conteo de tokens. |

La ganancia verificable vino de reducir el delta (un servicio, sin EF),
preparar el runbook, aprovechar el respaldo online vigente, autenticar en
una sesión supervisada reconectable y pedir al propietario sólo credenciales
y decisiones. No hay métricas homogéneas para calcular un porcentaje de
mejora frente a RC14.

- Se reabrió una ventana local porque la primera frase SSH no llegó a
  ingresarse; no fue un fallo del VPS ni se cambió la política del agente
  del sistema. Un formato de `docker inspect` asumía healthcheck en web;
  se corrigió la lectura opcional de ese campo, sin cambiar el servicio.
- El primer login privado dio 401; un reintento con la cuenta operativa
  de HF One dio 200. No se alteraron usuarios, permisos ni proxy.
- No hacer equivalentes un fallo de CLI, un fallo TLS, un 401 y un guard
  activo. Antes de reintentar, distinguir el punto de parada con una
  evidencia sanitizada. Custodiar en privado endpoints, material de acceso,
  diarios completos y configuración; aquí no se incorpora un lanzador.

## Seguridad y seguimiento

[#203](https://github.com/fhamann79/hfpos/issues/203) acredita el
[parche #204](https://github.com/fhamann79/hfpos/pull/204), su validación
R3 y la corrección efectiva del backend. El
[aviso](https://github.com/dotnet/announcements/issues/527) no implica
evidencia de explotación. El SDK de la imagen publicada del migrador aún
inventaría Bcl 10.0.2 en `dotnet-user-jwts` y System.Text.Json 10.0.1 en
`dotnet-format/BuildHost-net472`. No son rutas activas de HF One ni del
CLI EF, y esa imagen no fue instalada en el corte. Reevaluar si se
incorporan al flujo soportado o se exige inventario sin componentes afectados.

La [metodología permanente](../deployment-runbook.md#operacion-supervisada-201)
adapta estas prácticas al delta de cada release. DEV-532 sigue abierto;
#193 no se activa. No se autorizó otra release ni una nueva visita a Contabo.
