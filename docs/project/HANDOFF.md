# Retomar HF One

1. Leer [contexto](MASTER_CONTEXT.md) y [estado](PROJECT_STATUS.md); corroborar
   main remoto, PR abiertos, CI exacta e issues vivos.
2. Frente documental [#186](https://github.com/fhamann79/hfpos/issues/186)
   integrado por #187; estabilización [#134](https://github.com/fhamann79/hfpos/issues/134)
   sigue abierta.
3. Piloto con [backend y web RC14](RC14_OPERATIONS.md), v1.0 no cerrada;
   [#185](https://github.com/fhamann79/hfpos/issues/185)
   abierto. Los ciclos normales posteriores no cierran la incidencia. Ver
   [backlog](BACKLOG.md) para pendientes y bloqueos.

**Resiliencia fiscal integrada y aceptada en sintético:** [PR #188](https://github.com/fhamann79/hfpos/pull/188),
[matriz y límites](FISCAL_RESILIENCE.md). En producción desde el
[corte solo backend RC13](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7415185457).
#185 queda en observación por el origen no esclarecido del HTTP 500 de RC12,
no por implementación pendiente del alcance R3. No automatizar reenvíos
inciertos ni repetir pruebas fiscales reales. [#190](https://github.com/fhamann79/hfpos/issues/190)
está cerrado: [#192](https://github.com/fhamann79/hfpos/pull/192) integrado y
[aceptado en sintético el 07 dic](https://github.com/fhamann79/hfpos/issues/190#issuecomment-7486213533),
incluido en RC14 sin habilitar el correo automático. Las autorizaciones
de cortes previos no se extienden a nuevas operaciones R4.

El [lote UX](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7519067274)
quedó integrado con #194 y #196 y aceptado en sintético; #151 está cerrado.
Incluye recuperación fiscal y la revisión visual de Administración. El listado
conserva `AdminUsersRead`; muestra razón social y estructura con
`OpStructureRead` (la misma política de las opciones de edición), y nombre
comercial o razón social más RUC con `FiscalSettingsRead`. Las asignaciones
no cambian y la falta de etiquetas no impide listar. El lote se desplegó en
RC14. #193 (datos personales) sigue en el [backlog](BACKLOG.md)
sin activar. [#195 (UX de Inventario)](BACKLOG.md) quedó integrado y
aceptado en sintético e incluido en RC14. Para retomar operaciones, partir
del [cierre vigente](RC14_OPERATIONS.md). La excepción de #201 terminó con
RC14; cualquier próxima operación productiva exige autorización propia.
