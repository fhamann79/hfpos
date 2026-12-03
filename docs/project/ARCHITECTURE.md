# Arquitectura as-built

Corte de código: [main 7e9163f](https://github.com/fhamann79/hfpos/commit/7e9163f5a6dde6d2626898cf388bd4a6479c067c).
El árbol describe capacidades y configuración de referencia, no lo instalado
en cada entorno. Para operación reportada, ver [estado](PROJECT_STATUS.md).

| Capa | Implementación y punto de entrada |
| --- | --- |
| API | ASP.NET Core y .NET 10 LTS, EF Core/Npgsql 10: [proyecto](../../backend/Pos.Backend.Api/Pos.Backend.Api/Pos.Backend.Api.csproj), [composición DI, auth y health](../../backend/Pos.Backend.Api/Pos.Backend.Api/Program.cs). Core contiene reglas/contratos; Infrastructure persistencia y servicios; WebApi expone HTTP. Hay CRUD acotado con acceso a DbContext desde controllers; no extender ese patrón a lógica transaccional. [Política backend](../../backend/Pos.Backend.Api/Pos.Backend.Api/AGENTS.md). |
| Web | Angular standalone 21, TypeScript estricto, PrimeNG, RxJS/Signals. [Dependencias](../../frontend/pos-frontend/package.json), [rutas](../../frontend/pos-frontend/src/app/app.routes.ts) y [política frontend](../../frontend/pos-frontend/AGENTS.md). `core` alberga guards/interceptores/modelos, `features` los flujos operativos y `modules` auth/dashboard/plataforma. La UI no decide importes, stock ni autorización. |
| Persistencia | [PosDbContext](../../backend/Pos.Backend.Api/Pos.Backend.Api/Infrastructure/Data/PosDbContext.cs) y [migraciones/snapshot](../../backend/Pos.Backend.Api/Pos.Backend.Api/Migrations). CI usa PostgreSQL 16; la topología cohost admite PostgreSQL externo al Compose base. Contrastar esquema/modelo y SQL; no asumir que una query aislada o un filtro UI es una barrera multitenant. |
| Tenancy y RBAC | La API valida JWT y vigencia de la autorización/sesión; permisos server-side y separación plataforma/tenant. `CompanyId` y, cuando aplique, establecimiento/punto de emisión autorizados definen el alcance. Ver [claims, permisos, políticas](../../backend/Pos.Backend.Api/Pos.Backend.Api/Core/Security), [provisión](../../backend/Pos.Backend.Api/Pos.Backend.Api/Infrastructure/Services/PlatformTenantService.cs), [sesión revocable #79](https://github.com/fhamann79/hfpos/pull/79), [recuperación asistida](../assisted-password-recovery.md) y [migración del permiso ADMIN](../../backend/Pos.Backend.Api/Pos.Backend.Api/Migrations/20261119120000_ReconcileTenantAdminBatchPricePermission.cs). |
| Caja, compra y stock | [Ventas](../../backend/Pos.Backend.Api/Pos.Backend.Api/Infrastructure/Services/SalesService.cs), [caja](../../backend/Pos.Backend.Api/Pos.Backend.Api/Infrastructure/Services/CashSessionService.cs), [recepciones](../../backend/Pos.Backend.Api/Pos.Backend.Api/Infrastructure/Services/PurchaseReceiptService.cs), [inventario](../../backend/Pos.Backend.Api/Pos.Backend.Api/Infrastructure/Services/InventoryService.cs). Persistir y recuperar la intención sin duplicar efectos; la caja registra el total, no el efectivo recibido; preservar snapshots, movimientos y locks. Ver [checkout](../testing/BE-FE-527-checkout-recovery.md), [operaciones críticas](../testing/BE-FE-529-critical-operations-reliability.md), [apertura](../testing/BE-FE-526-initial-data.md) y [servicios sin stock](../testing/DEV-531-non-inventory-services.md). |
| Fiscal | Perfil efectivo y numeración en servidor; snapshots, XML firmado, recepción, autorización y RIDE no se recalculan por cambios actuales del catálogo. [Perfil fiscal](../testing/DEV-531-issue153-fiscal-core.md), [RIMPE y RIDE](../testing/DEV-531-rimpe-xml-ride.md), [fechas](../date-time-policy.md) y [certificados](../rc6-fiscal-trust-runbook.md). El [coordinador](../../backend/Pos.Backend.Api/Pos.Backend.Api/Infrastructure/Services/ElectronicIssuingCoordinator.cs) y [procesador](../../backend/Pos.Backend.Api/Pos.Backend.Api/Infrastructure/Services/ElectronicIssuingProcessor.cs) gobiernan trabajo persistente, leases, reintentos acotados y reconciliación, no un navegador abierto. SMTP es separado y no cambia validez fiscal. Ver [emisión autónoma](../testing/BE-FE-528-autonomous-electronic-issuing.md) y [recuperación extraordinaria](../testing/fiscal-reception-recovery.md). |

## Infraestructura y operación

- **Topología de referencia:** [Compose](../../deploy/compose) y [Nginx](../../deploy/nginx)
  separan web, API y migrador de intento único; PostgreSQL y keyring se
  custodian fuera del ciclo de vida de los contenedores de aplicación. La
  landing pública se sirve como HTML, login/rutas de aplicación como SPA y
  API/health por proxy. Ver [despliegue](../deployment-runbook.md),
  [cohost](../pilot-hosting-runbook.md) y [landing/SEO](../hf-one-landing-seo.md).
- **Configuración:** [contrato Production](../production-configuration.md)
  para validación de opciones, credenciales bajo custodia, Data Protection,
  transporte, health y límites de proxy. No copiar valores reales ni tratar
  ejemplos como configuración instalada. [Observabilidad](../observability-runbook.md)
  distingue logs, health y OTLP configurable, no demuestra un colector activo.
- **CI/CD:** [CI](../../.github/workflows/ci.yml) valida backend/PostgreSQL,
  coherencia EF, frontend/build/audit y recuperación TLS Windows; [Containers
  and recovery](../../.github/workflows/container-images.yml) valida imágenes
  y recuperación y publica por tag elegible de main con SBOM/provenance.
  [Governance](../../.github/workflows/governance.yml) es un gate de PR.
  El check conserva el nombre histórico «Backend (.NET 8 + PostgreSQL)»:
  instala SDK 10 y compila `net10.0`; laboratorios antiguos 528/529 no
  contradicen la [migración #168](https://github.com/fhamann79/hfpos/pull/168).
  [Solicitud supervisada](../../.github/workflows/supervised-operations.yml)
  no ejecuta remotamente. Publicar no despliega.
- **Corte y recuperación:** [operaciones supervisadas](../supervised-operations.md),
  [procedimiento fijado a RC11](../../scripts/ops/rc11/README.md) y
  [recuperación de desastre](../disaster-recovery.md). Respaldo coherente de
  PostgreSQL, keyring y configuración, cifrado y retenido offsite; restaurar
  en aislamiento y verificar aplicación, no solo el dump. [Respaldo horario y
  retención](../hourly-backup-recovery.md), [restore aislado](../human-isolated-recovery.md)
  y [verificación de app](../human-restored-application-verification.md).
  RPO de una hora y RTO objetivo de cuatro horas, retención de 30 días;
  objetivos no son medición ni garantía. No reejecutar un corte ambiguo,
  sustituir un digest ni revertir la DB como parte de un rollback ordinario.

Las [pruebas de integración](../../backend/Pos.Backend.Api/Pos.Backend.Api.Tests/Integration)
y los [casos documentados](../testing) son referencias de regresión; usar
PostgreSQL efímero, SRI ficticio y certificados sintéticos cuando corresponda.
Para ensayos y compatibilidad, consultar [readiness del piloto](../release-pilot-readiness.md)
y [transición .NET 10](../dev-532-dotnet10-lts.md) como documentos fechados,
no como prueba de operación actual.
