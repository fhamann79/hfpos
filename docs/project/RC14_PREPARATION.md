# RC14: requisitos de preparación

Estado histórico: preparación previa al corte. RC14 fue publicada el
9 de diciembre, y desplegada y verificada el 14 de diciembre de 2026.
Ver el [acta y runbook de cierre](RC14_OPERATIONS.md); este plan no autoriza
publicar, migrar ni desplegar otra vez.

[#200](https://github.com/fhamann79/hfpos/pull/200) corrige únicamente el
teardown de la prueba DOM de Transferencias que bloqueaba CI en main.
No altera lo aceptado visualmente ni el contenido de las imágenes.

## Delta integrado desde RC13

La combinación productiva antes del corte era backend RC13 y web RC12.
RC14 requiere coordinar **backend y web**, no solo cambiar el backend:
[#192](https://github.com/fhamann79/hfpos/pull/192) incorpora correo de
facturas autorizadas y su control de envíos manuales; el frontend anterior
no puede confirmar un reenvío gestionado. [#194](https://github.com/fhamann79/hfpos/pull/194)
mejora recuperación fiscal y contexto de usuarios, [#196](https://github.com/fhamann79/hfpos/pull/196)
corrige Administración y [#198](https://github.com/fhamann79/hfpos/pull/198)
mejora Inventario (incluye búsqueda de stock por código y barras en el
backend). El candidato conserva la landing y la resiliencia fiscal de RC13.
No cambiar PostgreSQL, TLS, certificados, keyring ni configuración del SRI.

## Antes de publicar y cortar

- Fijar un SHA integrado con CI verde. Tras autorización separada publicar
  backend, web y migrations desde ese SHA; comprobar revisión OCI,
  linux/amd64, procedencia y digests inmutables. Confirmar también los
  digests efectivos anteriores para retorno: no inferirlos del nombre RC.
- Bajo R4 supervisado, preflight de Compose efectivo, cierre verificable
  del ingreso IPv4/IPv6 preservando SSH, y pausa de escritores y labores
  fiscal/SMTP. Antes de migrar, verificar que el historial EF tiene las
  65 migraciones esperadas y solo falta `20261204210001_AddAutomaticInvoiceEmailOutbox`.
  Contrastar el historial y no solo el conteo; comprobar que no haya envíos
  en curso o filas incompatibles con el nuevo índice único de estado
  `Sending`. Ante diferencias, no improvisar saneamiento.
- Generar una copia coherente de PostgreSQL y keyring con los escritores
  detenidos y preservar colas, marcadores, configuración y referencias
  previas. Verificar cifrado, tamaño, SHA-256 y disponibilidad fuera del
  VPS; conservar RPO de una hora y RTO objetivo de cuatro horas.
- Usar el migrador de RC14 con `hf_one_migrator` una sola vez, y acreditar
  el nuevo historial (66 entradas si se confirma la base de 65). La
  migración amplía `SaleInvoiceEmailDeliveries` y `CompanyEmailSettings`
  y añade índices y FK; no realiza backfill de correo. Actualizar backend
  y web por digest con ingreso cerrado. Antes del primer arranque
  privado, acreditar con el mecanismo existente la contención de workers
  fiscales y de correo (sin reclamos ni escrituras en esas colas) y el
  bloqueo de egreso SRI/SMTP; mantener ambos hasta el gate humano de
  reapertura. Ni cerrar HTTPS ni apagar el opt-in reemplaza esos
  controles; bloquear egreso tampoco evita escrituras locales. Si no
  se demuestra el control efectivo, NO-GO. Verificar health, TLS privado,
  login y lecturas de documentos, Administración e Inventario. Reabrir
  solo con gate humano y verificar HTTPS externo en ambas familias. No
  emitir facturas reales de prueba ni enviar correos para el smoke.
- Mantener apagado el opt-in por empresa durante el corte. Habilitarlo
  posteriormente por decisión explícita y con SMTP habilitado/probado;
  no interpretar una aceptación por SMTP como entrega en buzón.

## Recuperación

Antes de comprometer EF y sin efectos nuevos, el retorno es al par
anterior verificado, sin tocar la base. Ante resultado ambiguo, o tras
aplicar EF, mantener contención y reconciliar historial y estado
durable: no repetir EF, no ejecutar `Down` ni reiniciar el flujo por
defecto. Preferir corrección hacia delante preservando outbox e
historial. Un retorno tras la migración requiere compatibilidad
demostrada y autorización; nunca volver ciegamente a RC13 tras un
opt-in o envío. Si una restauración fuera indispensable, requiere
autorización y conciliación de las escrituras y efectos SRI/SMTP
posteriores al respaldo; no repetir envíos inciertos.

Reutilizar el [corte supervisado acreditado de RC13](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7415185457)
para ingreso, verificación TLS privada y reapertura, y el migrador con
perfil separado del [runbook de despliegue](../deployment-runbook.md).
Usar el [flock existente](../hourly-backup-recovery.md#exclusion-de-mantenimiento)
sin volver a adquirirlo dentro del respaldo. No usar el corte solo backend
de RC13 sin adaptar el alcance de imágenes y migración de RC14.
Ver también [correo y recuperación](INVOICE_EMAIL.md) y
[continuidad](../disaster-recovery.md).
