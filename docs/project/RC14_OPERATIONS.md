# RC14: acta y runbook de cierre

**14 de diciembre de 2026, Ecuador.** Backend y web RC14 operativos en
Compose normal, con correo automático apagado. [Acta DEV-532](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7709866131),
[autorización R4](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7553515057) y
[publicación verificada](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7553451717).
Este registro no autoriza un nuevo corte. DEV-532 sigue abierto; #193 no se activa.

## Identidad y pruebas

El tag `v0.1.0-rc.14` resuelve a `c30f41497d1372dedd260e5029eca48936a7cedd`.
Publicación verificada para linux/amd64 el 9 de diciembre. El contraste productivo se hizo por
digest: backend y web quedaron activos; el migrador terminó con salida 0
y no quedó activo. PostgreSQL conservó su imagen y su contenedor.
El acta pública y la publicación acreditan los tres digests RC14. El digest
de PostgreSQL y la huella EF se transcriben de la lectura de reconciliación
supervisada conservada en custodia operativa, no del workflow de publicación.

| Componente | Referencia inmutable |
| --- | --- |
| Backend efectivo | `ghcr.io/fhamann79/hfpos-backend@sha256:f90a3ed9c77d8fbf2dc6bafd48acf35275b8b59c8c7902e8840f9c97f40e0015` |
| Web efectiva | `ghcr.io/fhamann79/hfpos-web@sha256:d849ef790384504817df43704047f1bb2c3c3cf801dc27784aa0e99ec747997a` |
| Migrador, no residente | `ghcr.io/fhamann79/hfpos-migrations@sha256:6aa229b70cd531e46520c307a51f6a4071635aa2be10426318fdf4190d1ce63c` |
| PostgreSQL sin cambio | `postgres:16.15-bookworm@sha256:0ea6700a3b4f0ae6ce746519073558aed4d88a79d8d07622a9a644946c7319c4` |

Se conservó un respaldo coherente de PostgreSQL y keyring, cifrado y
verificado fuera del VPS bajo el flock del respaldo existente. El recibo
completo queda en custodia operativa. EF pasó de 65 a 66 con un solo intento
de `20261204210001_AddAutomaticInvoiceEmailOutbox`, usando `hf_one_migrator`.
El historial de 66 entradas concilió con SHA-256
`4d8034f82ff3a8801c1dd935a1cf0145b3c173c597bf71e9c0ada80346b79ad9`.
No hubo segundo EF, Down ni restauración.

El cierre dual conservó SSH. Para validar en privado se usó un bridge
aislado de doble pila sin ruta por defecto al exterior, un lector temporal
sin escrituras, aplicaciones sin publicar puertos y huellas de colas antes
y después de las lecturas. Salud, inicio de sesión y lecturas autorizadas de
documentos, usuarios e inventario devolvieron HTTP 200; sesión privada exit 0.
Tras autorización expresa y gate TTY, se verificó el origen con el guard
activo antes de retirar el guard temporal. Dos observadores externos
acreditaron HTTPS y SSH por IPv4/IPv6, con HTTP 200 en salud y `/login`.
Se retiraron el rol, la red y el guard temporales; se conservó el guard
permanente y se restableció `unless-stopped` para el par. Ambos temporizadores
seguían activos y el comprobador de respaldo dio RPO menor a una hora.
La reapertura terminó con SSH exit 0. No hubo emisión ni correo de prueba.

## Ajuste de PUBLIC y reversión

La autenticación SCRAM no limitaba por sí sola las bases accesibles al
lector. Se revocaron exactamente 12 concesiones existentes, una sola vez
y con autorización específica, conservando permisos nominativos y de
propietarios. El siguiente inventario procede del ajuste exacto bajo
custodia del operador, no de una nueva consulta productiva:

- `CONNECT` a `PUBLIC` en `postgres` y `template1`. Se mantuvo `TEMP` en
  `postgres`; no se cambió HBA.
- `EXECUTE` a `PUBLIC` en la base de aplicación sobre 10 firmas de
  `pg_catalog`: `lo_creat(integer)`, `lo_create(oid)`,
  `lo_from_bytea(oid,bytea)`, `lo_put(oid,bigint,bytea)`,
  `lo_truncate(integer,integer)`, `lo_truncate64(integer,bigint)`,
  `lo_unlink(oid)`, `lowrite(integer,bytea)` y
  `pg_logical_emit_message(boolean,text,text)` /
  `pg_logical_emit_message(boolean,text,bytea)`. Las funciones nativas de
  lectura y cursor no quedaron sujetas a una revocación general.

**No hay reversión pendiente.** Si se aprueba una nueva R4 para revertir,
usar exclusivamente el procedimiento inverso y el diario ACL en custodia
operativa. Sus gates son: flock adquirido, lector retirado, sin dependencias
activas, comparación exacta con el inventario posterior y verificación de
propietario, versión, base y firmas. La evidencia final debe acreditar
las 12 concesiones efectivas restituidas, grants nominativos, salud y
temporizadores. No se fuerza la representación histórica de ACL nulas.
Ante divergencia, STOP sin restauración automática. No aplicar de nuevo
las revocaciones ni confundir un `CONNECT` nominativo temporal del lector
con un grant público.

## Componentes conservados y límites

El [runbook RC11](../../scripts/ops/rc11/Runbook-DEV532-RC11-ejecucion.md)
y el [respaldo horario](../../scripts/ops/hourly-backup/) aportaron mecanismos
reutilizados, no un plan RC14 ejecutable por sustitución de variables. El
archivo Git local **sin remoto** del operador conserva únicamente fuentes e
inputs revisados del transporte, las cargas acotadas, ACL, sonda y
reconciliación, sin credenciales, snapshots ni diarios productivos. GitHub
conserva las huellas calculadas sobre las copias locales y el contrato
operativo, no el paquete ligado al host:

| Componente histórico | SHA-256 |
| --- | --- |
| Carga congelada de observación | `ef5a6054803785598ee07b2d5ab654492a5b1fbc7e5c3d7b774092f1c636af48` |
| Carga de reanudación desde drenaje | `9c26893af043692fddf0531cb1f7956ab1ef28513606fb3037d2ffcf37d99022` |
| Transporte OpenSSH del cierre | `8615607cee31504e88ef81f4908b2a24e1c50db0c95d3ea4b7bff5a1dabdfe37` |
| Carga de validación y reapertura final | `aff0e70642a436cb9166cd0ee31b720ab55177e85b0c066e36ca57c27ffd3954` |
| Sonda dual de egreso | `5076aaf8b1a4aec124be7bb805d37d4f9c3e8d4dfc87ac7b08c54d59bc65095f` |
| Ajuste ACL bidireccional | `167927308cceb2e1e8e8e9d4cbdeb42f05500c57380c1fa127210059d04950dc` |

- **Transporte:** OpenSSH directo, TTY, host key estricta, sin multiplexación.
  Separar programa de stdin para que SSH, sudo y los gates no consuman la
  entrada de otra fase. Credenciales solo en la consola nativa.
- **Continuidad:** tmux para el corte supervisado; comprobar tipo de terminal
  y presencia del operador. Tras desconexión, consultar diario, flock,
  guard, historial EF y digests antes de decidir. La validación privada y
  la reapertura final fueron sesiones directas separadas, con sus propios
  controles y recibos; no continuar una mutación a ciegas.
- **Exclusión:** un solo flock existente; prestar su descriptor al respaldo,
  no volver a adquirirlo. Probar salida y reconciliación antes del corte.
- **Política:** excepción de Fernando al mecanismo de ejecución de [#201](https://github.com/fhamann79/hfpos/issues/201)
  solo para RC14. El archivo es evidencia para revisión, no un launcher
  universal ni permiso para reutilizarlo en otra release. Por instrucción
  expresa de Fernando, este cierre aplaza la incorporación permanente
  de #201 a la política del repositorio.

## Errores y lecciones

- **Autenticación y terminal.** Fallaron la multiplexación local, el paso de
  argumentos y un tmux sin capacidad `clear`. Ensayar el transporte real con
  credenciales sintéticas, salida persistente y códigos inequívocos.
- **Preflight fragmentado.** Separar metadatos de confianza, procedencia OCI,
  credenciales del migrador, ACL efectiva y barreras de red. Un negativo no
  acredita aislamiento sin destino alcanzable desde el control positivo.
  Una ruta IPv6 ausente en Windows no acredita cierre del VPS.
- **Proxy privado.** `GET /api/auth/me` devolvió 307 al mismo host después del
  login 200. Desde el espacio de red del proxy, sin credencial, se reprodujo
  IPv4 401 (desafío esperado) frente a IPv6 307. El backend solo reconocía la
  IPv4 del proxy. Se acotó Nginx privado a la IPv4 del backend, tras
  `nginx -t` y recarga; no se amplió la lista de confianza. Se verificó
  después el Compose normal por separado. No seguir redirecciones con token
  ni aceptar 307 como OK. Registrar método, ruta y código, sin cuerpos.
- **Recuperación.** SSH 255 o tmux sin recibo no indican si una fase corrió.
  La reanudación comprobó los marcadores antes de mutar. Acreditar respaldo,
  EF, contención, validación y retiro del guard como hitos distintos.
