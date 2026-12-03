# Estado verificable: 3 de diciembre de 2026

## Código y publicación

**Base de #185:** main remoto en [`3279c37a`](https://github.com/fhamann79/hfpos/commit/3279c37a876f48c0d401ef59823e77624507383d),
documentación #186 integrada por [#187](https://github.com/fhamann79/hfpos/pull/187).
[CI](https://github.com/fhamann79/hfpos/actions/runs/47210830869) y
[Containers and recovery](https://github.com/fhamann79/hfpos/actions/runs/47210830550)
SUCCESS para esa base, no para el trabajo de #185.

**Base de publicación RC12:**
[`7e9163f5a6dde6d2626898cf388bd4a6479c067c`](https://github.com/fhamann79/hfpos/commit/7e9163f5a6dde6d2626898cf388bd4a6479c067c),
integración [#184](https://github.com/fhamann79/hfpos/pull/184), cero PR
abiertos en la consulta. [CI](https://github.com/fhamann79/hfpos/actions/runs/46152552786)
y [Containers and recovery](https://github.com/fhamann79/hfpos/actions/runs/46152552787)
SUCCESS exactos. [Governance](https://github.com/fhamann79/hfpos/actions/runs/46152777582)
corresponde a #184, no a #186. El tag `v0.1.0-rc.12` resuelve al mismo
commit; [publicación GHCR](https://github.com/fhamann79/hfpos/actions/runs/46153827086)
exitosa, con [digests por componente y verificación OCI/SBOM/provenance](https://github.com/fhamann79/hfpos/issues/183#issuecomment-7240585881).

## Producción y aceptación reportadas

Última versión productiva acreditada por el registro operativo: **RC12**.
El [acta supervisada del 28 nov](https://github.com/fhamann79/hfpos/issues/183#issuecomment-7241064245)
registra backend/web fijados por digest, respaldo coherente verificado,
una única ejecución de `20261127230320_AddExtraordinaryInvoiceReception`
(EF 64 → 65), reapertura autorizada y comprobación pública IPv4/IPv6.
La [aceptación funcional](https://github.com/fhamann79/hfpos/issues/183#issuecomment-7241185646)
confirma recuperación de la factura original y conciliación, y cierra #183,
no DEV-532. Este corte documental no inspeccionó sitios, VPS, DB ni SRI.

El [piloto RC6](https://github.com/fhamann79/hfpos/issues/133#issuecomment-6502670493)
ya acreditó, de forma reportada, factura ordinaria autorizada, caja conciliada
y recuperación representativa. No extender esa aceptación a todos los tenants,
todas las operaciones fiscales o cada versión posterior.

## Matriz de capacidades

| Área | Acreditado y límite |
| --- | --- |
| Identidad, plataforma e incorporación | Provisión [#108](https://github.com/fhamann79/hfpos/pull/108), importación y readiness [#140](https://github.com/fhamann79/hfpos/pull/140), recuperación asistida [#144](https://github.com/fhamann79/hfpos/pull/144); no autoservicio por correo ni ciclo SaaS comercial. |
| POS, caja, compras y stock | Checkout idempotente/ticket [#141](https://github.com/fhamann79/hfpos/pull/141), fiabilidad [#143](https://github.com/fhamann79/hfpos/pull/143), estación POS [#171](https://github.com/fhamann79/hfpos/pull/171) y accesos [#172](https://github.com/fhamann79/hfpos/pull/172). No acredita pagos mixtos, crédito ni cuentas por pagar. |
| Catálogo, fiscalidad y reportes | Servicios sin inventario [#161](https://github.com/fhamann79/hfpos/pull/161), alta unificada [#167](https://github.com/fhamann79/hfpos/pull/167), clasificación [#177](https://github.com/fhamann79/hfpos/pull/177), precios [#178](https://github.com/fhamann79/hfpos/pull/178) y permiso ADMIN [#179](https://github.com/fhamann79/hfpos/pull/179). Reportes netos [#70](https://github.com/fhamann79/hfpos/pull/70); no actualización masiva de costo ni gestión consolidada 535. |
| Factura, nota de crédito y recuperación | Emisión delegada [#142](https://github.com/fhamann79/hfpos/pull/142), perfil y snapshots [#154](https://github.com/fhamann79/hfpos/pull/154), recuperación extraordinaria factura [#184](https://github.com/fhamann79/hfpos/pull/184). #185 documenta un HTTP 500 en recepción ordinaria, sin atribución concluyente al SRI final o a un intermediario. |
| Entrega SMTP | Según Fernando, 03 dic: prueba Resend exitosa y entrega real de una factura con XML autorizado y RIDE PDF; subdominio dedicado `notificaciones.hfone.app` verificado según capturas. [Registro del reporte #186](https://github.com/fhamann79/hfpos/issues/186). No verificado independientemente, no equivale a aceptación global ni a monitorización por correo; no repetir prueba real. |
| Web público | Landing integrada [#174](https://github.com/fhamann79/hfpos/pull/174)/[#176](https://github.com/fhamann79/hfpos/pull/176), [corte web-only reportado 17 nov](https://github.com/fhamann79/hfpos/issues/175#issuecomment-6957492356) y [aceptación www](https://github.com/fhamann79/hfpos/issues/175#issuecomment-6961285530). La frase «RC8 hasta R4» del [runbook](../hf-one-landing-seo.md) y el estado del 16 nov preceden ese corte; no certifican indexación ni el estado en vivo. |
| Operación y continuidad | Recuperación real RC6 [PASS reportado](https://github.com/fhamann79/hfpos/issues/133#issuecomment-6479950108) reemplaza el resultado parcial anterior; SMTP fue `NOT_PRESENT` en ese ensayo (la entrega Resend posterior no verifica su restauración). [Primera copia auto-v2](https://github.com/fhamann79/hfpos/issues/133#issuecomment-6480707761) y [ciclo normal con retención](https://github.com/fhamann79/hfpos/issues/159#issuecomment-6502655546) reportados. El [handoff de octubre](../r4-human-execution-handoff-2026-10-09.md) es histórico; el cierre no prueba RPO/RTO continuo. Supervisión local a cargo de Fernando; correo externo de alertas diferido (#134). |

## Riesgos y salida a v1.0

- [#185: diagnóstico de solo lectura registrado](https://github.com/fhamann79/hfpos/issues/185#issuecomment-7319462256):
  respuesta HTTP 500 correlacionada con el intento automático. El cuerpo no
  quedó disponible; no se conoce su origen preciso. No adjudicar el mismo
  código al incidente #183. El comprobante de #185 quedó conciliado según
  el issue; [tres ciclos delegados posteriores](https://github.com/fhamann79/hfpos/issues/185#issuecomment-7321716006)
  y apertura del detalle no reprodujeron la interferencia. El issue sigue
  abierto; [se aprobó resiliencia acotada R3](FISCAL_RESILIENCE.md), no el
  reenvío automático de recepción incierta. Pendientes publicación del PR,
  revisión, CI y aceptación sintética pre-merge para #185.
- Reconciliar señales de fiscal/caja/stock, respaldo/restauración y
  monitorización sin repetir evidencia válida por trámite. El [backlog](BACKLOG.md)
  distingue fricción, escalabilidad y riesgos sin decisión.
- [DEV-532](https://github.com/fhamann79/hfpos/issues/134) sigue activo.
  No se declara B0/M0 de todo el producto, aceptación final del piloto para
  v1.0, publicación de v1.0 ni autorización de corte. Los criterios de salida
  y la decisión de Fernando continúan en #134.
