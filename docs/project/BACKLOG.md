# Backlog operativo

Corte: 8 dic 2026. Los issues y sus comentarios gobiernan cada tarea; este
índice distingue prioridad operativa, alcance aprobado y propuestas. Un issue
abierto con PR integrado no prueba una deuda técnica ni autoriza cerrarlo.
Los [maestros](ROADMAP.md) se mantienen fuera de esta cola de trabajo.

| Tema | Estado y dependencia | Prioridad o decisión |
| --- | --- | --- |
| [#185](https://github.com/fhamann79/hfpos/issues/185) recepción fiscal ordinaria | [Resiliencia segura R3](FISCAL_RESILIENCE.md) completada e integrada por [#188](https://github.com/fhamann79/hfpos/pull/188), con aceptación sintética; backend en producción con RC13. | Abierto bajo #134 en observación: [HTTP 500 de RC12, origen no esclarecido](https://github.com/fhamann79/hfpos/issues/185#issuecomment-7319462256). Sin reenvío extraordinario automático ni nueva tarea funcional. |
| [#190](https://github.com/fhamann79/hfpos/issues/190) envío automático de factura autorizada por correo | Cerrado, integrado por [#192](https://github.com/fhamann79/hfpos/pull/192) y [aceptado el 07 dic](https://github.com/fhamann79/hfpos/issues/190#issuecomment-7486213533). | [Contrato y smoke sintético](INVOICE_EMAIL.md). No desplegado; apagado por defecto, sin retroactividad. |
| [#186](https://github.com/fhamann79/hfpos/issues/186) continuidad | Cerrado, integrado por #187. | Mantenimiento documental separado de las decisiones y gates de #185. |
| [#134: lote UX](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7519067274) | Leyenda fiscal de autorización conciliada y contexto legible en Usuarios en [#194](https://github.com/fhamann79/hfpos/pull/194); revisión visual de Administración en [#196](https://github.com/fhamann79/hfpos/pull/196). | Integrado y aceptado en sintético; no desplegado. DEV-532 sigue abierto. |
| [#134: generalizar despliegue supervisado](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7241185358) y [#158](https://github.com/fhamann79/hfpos/issues/158) | El lanzador versionado está fijado a RC11; generalización no entregada. #158 propone preflight multitenant global de solo lectura; controles de un corte no satisfacen criterios globales. | Pendientes, no equivalen a cambiar infraestructura ni a autorización R4; #158 cobra importancia al escalar tenants. |
| [#153](https://github.com/fhamann79/hfpos/issues/153), [#155](https://github.com/fhamann79/hfpos/issues/155), [#157](https://github.com/fhamann79/hfpos/issues/157) | #153 abierto: núcleo multirrégimen [#154](https://github.com/fhamann79/hfpos/pull/154) integrado, no certifica toda regla/operación. #155 cerrado tras [#177](https://github.com/fhamann79/hfpos/pull/177). #157 abierto: tarifas generales o temporales por vigencia, normativa y elegibilidad. | Verificar perfil/clasificación antes de habilitar cada tenant; #157 alta para contribuyentes afectados; no extender #154 ni recalcular historia. |
| [#156](https://github.com/fhamann79/hfpos/issues/156) costos/precios | Abierto; precios/margen/confirmación [integrados y aceptados](https://github.com/fhamann79/hfpos/issues/156#issuecomment-7010025410), reconciliación de permisos [#179](https://github.com/fhamann79/hfpos/pull/179). | Costo masivo fuera por [decisión expresa](https://github.com/fhamann79/hfpos/issues/156#issuecomment-6990543329); requiere política/separación de costo comercial versus valoración, sin alterar históricos. |
| [#151](https://github.com/fhamann79/hfpos/issues/151) UX de usuarios | Cerrado tras [aceptación visual consolidada](https://github.com/fhamann79/hfpos/pull/196#issuecomment-7519045342); RUC, establecimiento y punto legibles conforme a los permisos existentes. | Sin cambios de asignación ni de pertenencia a tenant; no desplegado. |
| [#193](https://github.com/fhamann79/hfpos/issues/193) protección de datos personales en Ecuador | Propuesta de avisos, consentimiento cuando corresponda y derechos del titular. | Prioridad alta propuesta; sin activar. Pendiente de análisis jurídico y aprobación de alcance; no acredita cumplimiento. |
| [#195](https://github.com/fhamann79/hfpos/issues/195) revisión UI/UX de Inventario | Visibilidad, Operaciones y Transferencias: estilos locales de PrimeNG, tablas y formularios adaptables, etiquetas operativas autorizadas, selector remoto por línea y filtros de productos por nombre, código interno o código de barras. | Cerrado tras integración de [#198](https://github.com/fhamann79/hfpos/pull/198) y aceptación visual. Sin cambios de stock, costos, reglas de transferencia ni permisos. Pendiente de liberación en RC14. |
| [#137: ampliación de catálogo](https://github.com/fhamann79/hfpos/issues/127#issuecomment-6988173864) | Ideas para categorías masivas, unidad/granel, inventario, proveedores y archivo. El adelanto #167 no las incluye. | Referencias de producto registradas, no requerimientos aprobados para implementar; dependen del alcance de 535. |
| [#162](https://github.com/fhamann79/hfpos/issues/162) certificado | Abierto; rectificación [#163](https://github.com/fhamann79/hfpos/pull/163) integrada/RC6. PKI propia descartada en ese alcance, diagnóstico de cadena informativo. | No reimplementar ni deducir validación de todos los certificados. Cualquier ampliación requiere evidencia y nuevo alcance. |
| [#173](https://github.com/fhamann79/hfpos/issues/173) / [#175](https://github.com/fhamann79/hfpos/issues/175) | Ambos abiertos, con código integrado y corte web-only acreditado por reporte. Ver [estado](PROJECT_STATUS.md). | No tratar «abierto» como landing pendiente de construir o desplegar. Indexación efectiva no acreditada. |
| [#159](https://github.com/fhamann79/hfpos/issues/159) respaldos | Cerrado con backup, checker y retención reportados. Supervisión local, alerta externa por correo diferida en [cierre #133](https://github.com/fhamann79/hfpos/issues/133#issuecomment-6502670493). | Reutilizar evidencia; objetivos vigentes en [runbook](../hourly-backup-recovery.md); vigilar continuidad, capacidad, alertas y periodicidad si hay señal material, sin repetir restore por trámite. |
| [#134: seguimiento RC11](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7031984575) | El acta pide comprobar continuidad de backups, política de reinicio ordinaria, retirada del cierre temporal y conservación del guard permanente. | Seguimiento no disruptivo registrado; no consta cierre individual de cada punto ni habilitación para tocar el host. El corte RC12 aporta comprobaciones nuevas, no certificación continua. |

## Issues anteriores: abiertos con implementación integrada

| Issue | Evidencia en main |
| --- | --- |
| [#103](https://github.com/fhamann79/hfpos/issues/103), transferencias multisedes | [#104](https://github.com/fhamann79/hfpos/pull/104). |
| [#105](https://github.com/fhamann79/hfpos/issues/105), conciliación de pagos/caja | [#106](https://github.com/fhamann79/hfpos/pull/106). |
| [#114](https://github.com/fhamann79/hfpos/issues/114), exportación de compras | [#117](https://github.com/fhamann79/hfpos/pull/117). |
| [#115](https://github.com/fhamann79/hfpos/issues/115), paginación/búsqueda de usuarios | [#116](https://github.com/fhamann79/hfpos/pull/116). |
| [#87](https://github.com/fhamann79/hfpos/issues/87), piloto de entrega paralela | Issue de proceso histórico; entregas [#95](https://github.com/fhamann79/hfpos/pull/95) y [#96](https://github.com/fhamann79/hfpos/pull/96) integradas, no es un frente funcional activo. |

No se resuelve aquí si alguno debe cerrarse administrativamente ni se declara
aceptación universal por sus merges. Consultar el
[inventario vivo de GitHub](https://github.com/fhamann79/hfpos/issues) para
cambios de prioridad y el [changelog](CHANGELOG.md) para entregas cerradas.
