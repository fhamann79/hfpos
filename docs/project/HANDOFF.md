# Retomar HF One

1. Leer [contexto](MASTER_CONTEXT.md) y [estado](PROJECT_STATUS.md); corroborar
   main remoto, PR abiertos, CI exacta e issues vivos.
2. Frente documental [#186](https://github.com/fhamann79/hfpos/issues/186)
   integrado por #187; estabilización [#134](https://github.com/fhamann79/hfpos/issues/134)
   sigue abierta.
3. Piloto con [backend RC15, web RC14 y PostgreSQL 16.15](RC15_OPERATIONS.md),
   v1.0 no cerrada;
   [#185](https://github.com/fhamann79/hfpos/issues/185)
   abierto. Los ciclos normales posteriores no cierran la incidencia. Ver
   [backlog](BACKLOG.md) para pendientes y bloqueos.
4. Para pruebas en Windows, consultar la [recuperación local de Docker y WSL](LOCAL_DOCKER_WSL.md). [#206](https://github.com/fhamann79/hfpos/issues/206) mantiene el seguimiento de los reinicios del equipo y del respaldo externo.

**Resiliencia fiscal integrada y aceptada en sintético:** [PR #188](https://github.com/fhamann79/hfpos/pull/188),
[matriz y límites](FISCAL_RESILIENCE.md). En producción desde el
[corte solo backend RC13](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7415185457).
#185 queda en observación por el origen no esclarecido del HTTP 500 de RC12,
no por implementación pendiente del alcance R3. No automatizar reenvíos
inciertos ni repetir pruebas fiscales reales. [#190](https://github.com/fhamann79/hfpos/issues/190)
está cerrado: [#192](https://github.com/fhamann79/hfpos/pull/192) integrado y
[aceptado en sintético el 07 dic](https://github.com/fhamann79/hfpos/issues/190#issuecomment-7486213533),
incluido desde RC14, con opt-in por empresa que RC15 no modificó. Las autorizaciones
de cortes previos no se extienden a nuevas operaciones R4.

El [lote UX](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7519067274)
quedó integrado con #194 y #196 y aceptado en sintético; #151 está cerrado.
Incluye recuperación fiscal y la revisión visual de Administración. El listado
conserva `AdminUsersRead`; muestra razón social y estructura con
`OpStructureRead` (la misma política de las opciones de edición), y nombre
comercial o razón social más RUC con `FiscalSettingsRead`. Las asignaciones
no cambian y la falta de etiquetas no impide listar. El lote se desplegó en
RC14. [#193 (datos personales)](https://github.com/fhamann79/hfpos/issues/193)
quedó integrado y aceptado en sintético por [#208](https://github.com/fhamann79/hfpos/pull/208).
Alcance funcional completado y validado. La fase 2 consolidó los tres borradores en el expediente privado. Pendientes la aprobación jurídica de los textos exactos, la cobertura de proveedores y la ejecución acreditada de conservación, devolución y supresión antes de incorporar terceros.
El expediente privado conserva los textos, el anexo de proveedores y los datos de contacto por completar. Consultar [fase 2](PRIVACY_OPERATIONS.md#fase-2-decisiones-y-límites).
Sin release ni despliegue. La matrícula usa tres etapas, separa las acciones tras
la entrega por cuenta y aísla al representante exclusivamente contractual del
acceso comercial. La edición de avisos sigue cuatro etapas guiadas. Consultar
[flujos, migraciones, gates y recorrido sintético](PRIVACY_OPERATIONS.md)
y [borradores no publicables](PRIVACY_LEGAL_DRAFTS.md).
[#195 (UX de Inventario)](BACKLOG.md) quedó integrado y
aceptado en sintético e incluido desde RC14. Para retomar operaciones, partir
del [cierre RC15](RC15_OPERATIONS.md) y la
[metodología de #201](../deployment-runbook.md#operacion-supervisada-201).
La excepción terminó con RC14; preparar la siguiente release desde su delta
efectivo y obtener autorización propia antes de tocar producción.
