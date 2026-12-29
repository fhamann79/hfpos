# Estado verificable: 29 de diciembre de 2026

## Código y publicación

[#193](https://github.com/fhamann79/hfpos/issues/193) · [PR #208](https://github.com/fhamann79/hfpos/pull/208) integrado en [`7fa6381`](https://github.com/fhamann79/hfpos/commit/7fa63814ea5982a333cec320745998f8a4c91780).
Fernando aceptó el recorrido sintético y la experiencia de uso del HEAD
`74e4f8c6b1c6c5acf917691a07f41185d288fec5`. [Evidencia R3](https://github.com/fhamann79/hfpos/pull/208#issuecomment-8036714433)
y [guía de flujos anterior al corte](PRIVACY_OPERATIONS.md). El cierre de RC16 actualiza el estado del despliegue y de la identificación privada. Alcance funcional completado, validado y desplegado en RC16. El expediente privado incluye los tres textos revisados y el registro interno. Fernando aprobó la identificación y los canales. Fernando aprobó los textos simplificados y condiciones comerciales. Pendiente cotejo operativo y autorización de publicación. Para incorporar terceros siguen pendientes la cobertura de proveedores y la ejecución acreditada de conservación, devolución y supresión.

**RC16 desplegada el 29 dic.** [Release](https://github.com/fhamann79/hfpos/releases/tag/v0.1.0-rc.16) en `ebfb3554`, [imágenes oficiales](https://github.com/fhamann79/hfpos/actions/runs/52573851379). [#211](https://github.com/fhamann79/hfpos/pull/211) integró en `428e808` el [procedimiento preferente](../deployment-runbook.md#operacion-supervisada-201) con Git Bash, agente temporal y tmux. [Cierre DEV-532](../dev-532-dotnet10-lts.md#cierre-operativo-rc16).

**RC15 publicada y desplegada como corrección de seguridad.**
[`v0.1.0-rc.15`](https://github.com/fhamann79/hfpos/tree/v0.1.0-rc.15) apunta a
`d5821ee47328802fbdebddebc36b037f6879604a`. Ver
[acta, digests y residual del SDK](RC15_OPERATIONS.md).

**RC14 publicada y desplegada.** Tag `v0.1.0-rc.14` en
`c30f41497d1372dedd260e5029eca48936a7cedd`; [acta y digests](RC14_OPERATIONS.md).

**Inventario:** [PR #198](https://github.com/fhamann79/hfpos/pull/198)
integrado, con [aceptación humana pre-merge](https://github.com/fhamann79/hfpos/pull/198#issuecomment-7529566230)
sobre `4974108f`. Visibilidad, Operaciones y Transferencias mejoran presentación
y búsqueda sin cambiar escrituras ni reglas de stock. El
[alcance técnico de RC14](RC14_PREPARATION.md) describe su liberación.

**Lote UX de DEV-532:** [#194](https://github.com/fhamann79/hfpos/pull/194)
integrado en `7936135` y [#196](https://github.com/fhamann79/hfpos/pull/196)
en [`3223b14`](https://github.com/fhamann79/hfpos/commit/3223b1408bf8a1888d12085434e33bb0c939d08b).
La [aceptación visual sintética del 08 dic](https://github.com/fhamann79/hfpos/pull/196#issuecomment-7519045342)
cubre recuperación fiscal, etiquetas de contexto y la corrección visual de
Administración. [#151](https://github.com/fhamann79/hfpos/issues/151) cerrado;
DEV-532 sigue abierto. El lote quedó desplegado en RC14.

**Integración de #190:** [PR #192](https://github.com/fhamann79/hfpos/pull/192)
integrado en [`be1f7f5`](https://github.com/fhamann79/hfpos/commit/be1f7f5108903f3e4dfcee5daa713dfaa76909c6).
[Acta del 07 dic](https://github.com/fhamann79/hfpos/issues/190#issuecomment-7486213533):
aceptación humana R3, 1/1 correcto, [CI](https://github.com/fhamann79/hfpos/actions/runs/47847001151)
y [Containers](https://github.com/fhamann79/hfpos/actions/runs/47847001099) exitosos.
[Correo automático](INVOICE_EMAIL.md) apagado por defecto, sin retroactividad.
Incluido en RC14, sin habilitar el correo automático.

**Integración fiscal de #185:** [PR #188](https://github.com/fhamann79/hfpos/pull/188)
integrado en [`0592510`](https://github.com/fhamann79/hfpos/commit/0592510b7fa996e7f96d9054d412096e3171cb7e).
[Validación humana reportada: 19/19 PASS](https://github.com/fhamann79/hfpos/pull/188#issuecomment-7394711114);
[CI](https://github.com/fhamann79/hfpos/actions/runs/47221107835) y
[Containers](https://github.com/fhamann79/hfpos/actions/runs/47221107823) del
commit de integración. [Resiliencia fiscal](FISCAL_RESILIENCE.md) incluida en
RC13. La consolidación #186 se integró por [#187](https://github.com/fhamann79/hfpos/pull/187).

**Base de publicación RC13:** [`529454e`](https://github.com/fhamann79/hfpos/commit/529454ecc4110fe461dd77f4b761c369bb86bcc1).
El [workflow](https://github.com/fhamann79/hfpos/actions/runs/47353483436) publicó
los tres componentes. [Digests, revisión, SBOM y procedencia comprobados](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7414346158).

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

**Producción verificada: backend y web RC16, PostgreSQL 16.15.**
Una ejecución del migrador llevó EF de 66 a 68. Cuatro empresas activas, cuatro roles ADMIN con permisos de privacidad y excepción de operación propia limitada a HFSISTEMAS. Validación autenticada de su administrador. HTTPS reabierto con autorización, TLS y salud comprobados por IPv4 e IPv6. Respaldo externo verificado antes del corte y tras la reanudación programada. Sin publicación, constancias ni altas de terceros. El [backlog](BACKLOG.md) registra aparte el fallo SMTP previo.

**Antecedente: backend RC15, web RC14, PostgreSQL 16.15.**
El [acta del 16 dic](RC15_OPERATIONS.md) registra EF 66 sin cambios,
respaldo externo vigente, validación privada y reapertura dual. El corte no
modificó correo automático, configuración fiscal ni permisos.

**Antecedente: backend y web RC14.** El
[acta del 14 dic](RC14_OPERATIONS.md) acredita EF 66, respaldo externo, salud,
login y reapertura dual. Correo automático apagado.

**Antecedente: backend RC13 y web RC12.** El
[acta del 4 dic](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7415185457)
registra respaldo coherente cifrado verificado fuera del VPS, EF 65 sin
migraciones, preservación de PostgreSQL, keyring, TLS y configuración fiscal,
y reapertura supervisada con HTTPS 200 por IPv4 e IPv6. No se probó mediante
emisión ni se contactó al SRI de prueba. La actualización no acredita una causa
raíz para el HTTP 500 de RC12.

**Antecedente: RC12.**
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
  abierto en observación por el origen del HTTP 500, no por falta de la
  implementación R3. [#188](https://github.com/fhamann79/hfpos/pull/188) no
  acredita un arreglo productivo ni habilita el reenvío automático de
  recepciones inciertas.
- Reconciliar señales de fiscal/caja/stock, respaldo/restauración y
  monitorización sin repetir evidencia válida por trámite. El [backlog](BACKLOG.md)
  distingue fricción, escalabilidad y riesgos sin decisión.
- [DEV-532](https://github.com/fhamann79/hfpos/issues/134) sigue activo.
  No se declara B0/M0 de todo el producto, aceptación final del piloto para
  v1.0, publicación de v1.0 ni autorización de corte. Los criterios de salida
  y la decisión de Fernando continúan en #134.
