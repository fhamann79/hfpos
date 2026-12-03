# HF One: contexto del proyecto

HF One es una plataforma de gestión comercial y facturación electrónica para
pequeñas y medianas empresas de Ecuador. El piloto prioriza comercio minorista
y servicios: catálogo, compras, inventario, venta al contado, caja, ticket
interno, factura y nota de crédito. Admite compañías, establecimientos y puntos
de emisión. No es un ERP corporativo: un medio principal por venta es el alcance
base, no una promesa de pagos mixtos, cartera, cuentas por pagar, contabilidad,
comercio electrónico o modo offline. Fuentes: [perfil piloto #127](https://github.com/fhamann79/hfpos/issues/127)
y [dirección comercial](https://github.com/fhamann79/hfpos/issues/127#issuecomment-6832747253).

## Mapa y orden de lectura

1. Aquí: producto, límites y fuentes. Después, [estado](PROJECT_STATUS.md) para
   saber qué existe y qué consta en producción, y [handoff](HANDOFF.md) para
   ubicar el frente y el siguiente paso.
2. [Roadmap](ROADMAP.md) para secuencia y alcance; [backlog](BACKLOG.md) para
   asuntos puntuales y divergencias administrativas. Abrir los issues vivos.
3. [Arquitectura](ARCHITECTURE.md) para código, pruebas y runbooks;
   [decisiones](DECISIONS.md) para el porqué; [changelog](CHANGELOG.md) para
   hitos, tags y publicaciones.

La UI Angular cubre plataforma, administración y operación; la API .NET
autoriza y ejecuta las reglas de negocio con PostgreSQL. La emisión electrónica
usa trabajo persistente; correo y UI no son autoridad de estado fiscal.

## Roles y límites

Fernando decide alcance, aceptación humana y autorización R4 específica. Codex
coordinador reconcilia, delega y verifica los gates; el implementador es único
por frente acoplado y no integra su propio PR; la revisión es independiente.
En el producto, plataforma y tenant tienen autoridades distintas; permisos y
contexto operativo se validan en servidor. La [política raíz](../../AGENTS.md)
fija los límites, no estas páginas. Usar datos sintéticos y recursos
desechables; no traer datos reales, certificados ni secretos a agentes, CI o
documentación, ni tocar producción desde [#186](https://github.com/fhamann79/hfpos/issues/186).

## Continuidad documental

- **Al retomar**, el coordinador o agente del frente lee contexto, estado y
  handoff; contrasta SHA remoto, PR/CI del SHA exacto, issues y comentarios
  posteriores. El autor indica fecha y alcance de lo que comprobó.
- **Al cerrar**, el autor actualiza solo las páginas afectadas y enlaza PR,
  issue, ejecución o aceptación; el coordinador revisa consistencia con el flujo
  vigente. No abrir un PR documental redundante por cada comentario.
- **Al publicar o desplegar**, el coordinador registra el evento real, tag,
  commit, componente y digest cuando corresponda, fuente y límites de la
  aceptación. Separar evidencia directa de lo reportado por el operador.
- **Precedencia:** AGENTS integrado para gobernanza; main para código;
  issues, PR y evidencias fechadas para decisiones; evidencia operativa para
  producción. Estas páginas son un mapa reconciliado, no una autorización.
  Conservar documentos históricos y anotar discrepancias en el mapa.

Flujo vigente: [desarrollo](../ai-native/DEVELOPMENT_WORKFLOW.md) y
[revisión](../ai-native/CODE_REVIEW.md).
