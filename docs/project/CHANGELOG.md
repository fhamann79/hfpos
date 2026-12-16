# Historial verificable

Cambios representativos, no inventario de commits. En la tabla RC, el SHA es
el **commit al que resuelve el tag**, no el objeto de un tag anotado. El run
de GitHub Actions acredita publicación de imágenes en GHCR (backend, web y
migraciones), no un GitHub Release, el digest instalado en cada host ni un
despliegue. El campo operativo enlaza reportes; «sin evidencia» no dice que
una operación nunca ocurrió.

## Antes del piloto

- **Abr–may 2026:** inicio del [monorepo](https://github.com/fhamann79/hfpos/commit/b5e649d)
  e importación del [backend](https://github.com/fhamann79/hfpos/commit/9339a98)
  y [frontend](https://github.com/fhamann79/hfpos/commit/0ae8786) el 20 de abril;
  [estación POS](https://github.com/fhamann79/hfpos/pull/4) y
  [contexto comercial de ventas](https://github.com/fhamann79/hfpos/pull/6);
  [IVA](https://github.com/fhamann79/hfpos/pull/8) y [descuentos](https://github.com/fhamann79/hfpos/pull/11);
  desde [numeración](https://github.com/fhamann79/hfpos/pull/12) hasta
  [validación fiscal](https://github.com/fhamann79/hfpos/pull/22).
- **Jun–jul:** [readiness](https://github.com/fhamann79/hfpos/pull/23),
  [XAdES](https://github.com/fhamann79/hfpos/pull/27), [proveedores](https://github.com/fhamann79/hfpos/pull/45),
  [recepciones](https://github.com/fhamann79/hfpos/pull/46) y [caja](https://github.com/fhamann79/hfpos/pull/49).
- **Jul–sep:** numeración y ciclo de [notas de crédito](https://github.com/fhamann79/hfpos/pull/55),
  [stock](https://github.com/fhamann79/hfpos/pull/68), [reembolsos](https://github.com/fhamann79/hfpos/pull/69)
  y [ventas netas](https://github.com/fhamann79/hfpos/pull/70); después
  [aislamiento SaaS](https://github.com/fhamann79/hfpos/pull/71),
  [revocación JWT](https://github.com/fhamann79/hfpos/pull/79) y
  [gobernanza inicial](https://github.com/fhamann79/hfpos/pull/81).
- **Sep–oct:** [plataforma y provisión](https://github.com/fhamann79/hfpos/pull/108),
  [configuración](https://github.com/fhamann79/hfpos/pull/110),
  [contenedores y recuperación](https://github.com/fhamann79/hfpos/pull/112),
  luego 526–530 [según roadmap](ROADMAP.md). El 5 de octubre se integró
  [preparación del piloto](https://github.com/fhamann79/hfpos/pull/145).

## Candidatos publicados

Fechas de publicación, no necesariamente fechas de creación local del tag.

| Tag | Commit | Publicación | Integración representativa y evidencia operativa |
| --- | --- | --- | --- |
| v0.1.0-rc.1 | `99b92e0` | [06 oct](https://github.com/fhamann79/hfpos/actions/runs/37485387731) | Packaging/cohost [#146](https://github.com/fhamann79/hfpos/pull/146); [identidad y digests](https://github.com/fhamann79/hfpos/issues/133#issuecomment-6019598486), publicación sin acreditar piloto abierto. |
| v0.1.0-rc.2 | `485fa33` | [19 oct](https://github.com/fhamann79/hfpos/actions/runs/39285437588) | Identidad fiscal del certificado [#150](https://github.com/fhamann79/hfpos/pull/150); [publicación sin deploy](https://github.com/fhamann79/hfpos/issues/133#issuecomment-6272303748). |
| v0.1.0-rc.3 | `8afe571` | [20 oct](https://github.com/fhamann79/hfpos/actions/runs/39449279082) | XML RIMPE y RIDE [#152](https://github.com/fhamann79/hfpos/pull/152); sin evidencia de corte propio. |
| v0.1.0-rc.4 | `efd85de` | [21 oct](https://github.com/fhamann79/hfpos/actions/runs/39660613215) | Núcleo fiscal multirrégimen [#154](https://github.com/fhamann79/hfpos/pull/154); base operativa previa referida en el [runbook de servicios](../testing/DEV-531-non-inventory-services.md), no prueba independiente del corte. |
| v0.1.0-rc.5 | `c5c8539` | [23 oct](https://github.com/fhamann79/hfpos/actions/runs/39991568291) | Servicios sin inventario [#161](https://github.com/fhamann79/hfpos/pull/161); no se acredita corte individual aquí. |
| v0.1.0-rc.6 | `52403ce` | [27 oct](https://github.com/fhamann79/hfpos/actions/runs/40561755312) | Aptitud de firma y diagnóstico [#163](https://github.com/fhamann79/hfpos/pull/163); [piloto, factura ordinaria y recuperación aceptados](https://github.com/fhamann79/hfpos/issues/133#issuecomment-6502670493). Los PR posteriores [#165](https://github.com/fhamann79/hfpos/pull/165) y [#166](https://github.com/fhamann79/hfpos/pull/166) no cambian ese tag: respaldo online y retención. |
| v0.1.0-rc.7 | `580b970` | [06 nov](https://github.com/fhamann79/hfpos/actions/runs/42247617740) | Alta unificada [#167](https://github.com/fhamann79/hfpos/pull/167) y .NET 10 [#168](https://github.com/fhamann79/hfpos/pull/168). Backend-only primero, [aceptado 06 nov](https://github.com/fhamann79/hfpos/issues/134#issuecomment-6695458745); [web-only aceptado 10 nov](https://github.com/fhamann79/hfpos/issues/134#issuecomment-6774204485). |
| v0.1.0-rc.8 | `68bc59f` | [12 nov](https://github.com/fhamann79/hfpos/actions/runs/43289320321) | Visibilidad/foco [#170](https://github.com/fhamann79/hfpos/pull/170), corrección UX [#171](https://github.com/fhamann79/hfpos/pull/171), favoritos y más vendidos [#172](https://github.com/fhamann79/hfpos/pull/172). [Corte reportado 16 nov](https://github.com/fhamann79/hfpos/issues/134#issuecomment-6928078147), distinto del corte web de landing posterior. |
| v0.1.0-rc.9 | `e9a13d0` | [18 nov](https://github.com/fhamann79/hfpos/actions/runs/44374657168) | Clasificación fiscal por lote [#177](https://github.com/fhamann79/hfpos/pull/177); [plan separado inicialmente no ejecutado](https://github.com/fhamann79/hfpos/issues/134#issuecomment-6988638832). |
| v0.1.0-rc.10 | `3a12188` | [19 nov](https://github.com/fhamann79/hfpos/actions/runs/44552592845) | Lotes de precio [#178](https://github.com/fhamann79/hfpos/pull/178); la [decisión integral RC11](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7016094764) conserva RC9 y RC10 publicadas, no desplegadas. |
| v0.1.0-rc.11 | `8c80d84` | [19 nov](https://github.com/fhamann79/hfpos/actions/runs/44587596107) | Permiso ADMIN para lotes [#179](https://github.com/fhamann79/hfpos/pull/179). [Corte y reapertura reportados 20 nov](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7031984575); el acta no acredita una factura nueva autorizada en ese momento. |
| v0.1.0-rc.12 | `7e9163f` | [28 nov](https://github.com/fhamann79/hfpos/actions/runs/46153827086) | Recuperación de recepción incierta [#184](https://github.com/fhamann79/hfpos/pull/184); [despliegue y aceptación delimitada](PROJECT_STATUS.md#producción-y-aceptación-reportadas). |
| v0.1.0-rc.13 | `529454e` | [04 dic](https://github.com/fhamann79/hfpos/actions/runs/47353483436) | Resiliencia y observabilidad fiscal [#188](https://github.com/fhamann79/hfpos/pull/188); [corte solo backend, sin migraciones, con web RC12](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7415185457). |
| v0.1.0-rc.14 | `c30f414` | [09 dic](https://github.com/fhamann79/hfpos/actions/runs/48317913038) | Correo automático apagado, mejoras UX y de Inventario; [backend y web en producción desde el 14 dic, EF 66](RC14_OPERATIONS.md). |
| v0.1.0-rc.15 | `d5821ee` | [15 dic](https://github.com/fhamann79/hfpos/actions/runs/49616762648) | Parche CVE-2026-128145; [backend en producción el 16 dic](RC15_OPERATIONS.md), web RC14 y EF 66 sin cambios. |

**Landing, canal web-only separado (17 nov):** código [#174](https://github.com/fhamann79/hfpos/pull/174)
y [#176](https://github.com/fhamann79/hfpos/pull/176), [OCI publicada](https://github.com/fhamann79/hfpos/issues/175#issuecomment-6955511269),
[corte web reportado](https://github.com/fhamann79/hfpos/issues/175#issuecomment-6957492356)
y [aceptación www](https://github.com/fhamann79/hfpos/issues/175#issuecomment-6961285530).
No equivale a subir el backend de RC8 ni a desplegar RC9.
Para diferencias actuales entre lo integrado y lo operado, ver [estado](PROJECT_STATUS.md).
