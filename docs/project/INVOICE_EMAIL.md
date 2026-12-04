# DEV-532 / #190: correo de factura autorizada

[Alcance aprobado](https://github.com/fhamann79/hfpos/issues/190#issuecomment-7423817252).
R3 por persistencia, coordinación y aislamiento tenant. No modifica la decisión
fiscal, ventas, stock, caja, permisos ni el ciclo de notas de crédito.

- **Activación:** Configuración fiscal > Correo SMTP > Enviar automáticamente nuevas
  facturas autorizadas. Empieza apagada, aun con SMTP habilitado. Solo la primera
  autorización persistida mientras está activa crea un trabajo, incluso si la
  venta se hizo antes o la autorización llegó por recuperación. No hay backfill.
- **Documento y destinatario:** el correo usa el snapshot de la venta, nunca el
  email actual de la ficha. El XML debe pertenecer al intento SRI asociado y
  contener el comprobante firmado original; el RIDE se genera desde ese XML y
  los datos persistidos de la factura, sin aplicar el branding actual. Si faltan
  destinatario, evidencia válida o SMTP probado, el historial muestra la
  incidencia sin alterar la autorización.
- **Despacho:** el trabajo revalida empresa, establecimiento, punto, opt-in de
  la misma activación y SMTP habilitado/probado antes de reservar un intento.
  Desactivar antes de la reserva impide el envío; volver a activar no habilita
  trabajos de la activación anterior. Un intento ya reservado puede terminar.
- **Resultados:** «Aceptado por SMTP» no confirma entrega en buzón. Una
  negativa transitoria verificable (incluida cuota expresada por un rechazo
  SMTP 4xx) permite dos reintentos, a los 5 y 30 minutos. SMTP 5xx definitivo
  termina el intento. No se consulta ni estima la cuota restante del proveedor.
  La pérdida de respuesta o el reinicio sin resultado durable termina en
  «Incierto»; no se reenvía automáticamente ni por el botón manual. Verificar
  con el proveedor, sin borrar ni cambiar el estado local para forzar un envío.
- **Manual:** conserva el permiso existente. La repetición de una solicitud
  identificada devuelve su resultado durable. Después de una aceptación
  inequívoca, un nuevo envío requiere confirmación explícita; después de un
  rechazo definitivo, corregir el problema y abrir un nuevo envío. Si un
  intento manual aceptado o incierto toma el control, la entrega automática
  pendiente se marca omitida, incluso si el manual se dirigió a otro correo.
  El frontend anterior puede hacer un primer envío manual, pero no confirmar
  un reenvío gestionado; esa operación requiere el frontend de #190.

## Smoke pre-merge

Ejecutar en PostgreSQL efímero con nombre `hfpos_test_*`, mediante
`HF_POS_TEST_CONNECTION_STRING`. El harness **recrea y vacía** esa base;
no usar desarrollo persistente, producción, datos reales, SRI ni SMTP reales.
Usar el SDK del repositorio (en Windows, el SDK portátil acordado).

```powershell
dotnet test backend/Pos.Backend.Api/Pos.Backend.Api.Tests --configuration Release --filter 'FullyQualifiedName~Smoke_opt_in_late_authorization_attachments_and_uncertainty' --logger 'console;verbosity=normal'
```

Fernando observa el PASS: una factura autorizada con el opt-in apagado no
se encola; activar y luego autorizar tardíamente otra produce exactamente un
correo capturado al snapshot, con XML igual al firmado y PDF válido. Para una
tercera factura se pierde la respuesta SMTP: el historial sanitizado indica
«Incierto» y ni una nueva pasada del worker ni una solicitud manual emiten
otro correo. Aceptación humana pendiente (`VALIDADO OK`); este smoke no autoriza
publicar, migrar ni desplegar en producción.

## Recuperación futura

Quiescer los workers de correo y el envío manual antes de un corte, y preservar
el outbox y sus marcadores durables (en particular `Sending` e `Uncertain`) en
el backup. No abrir clones, ensayos ni restauraciones a SMTP real: negar egreso
SMTP y mantener los workers sin autoridad. La restauración verificada con un
rol de solo lectura ya deniega `FOR UPDATE`; esa barrera se conserva, no
sustituye el aislamiento de egreso. Una copia anterior a una aceptación SMTP
puede no contener su marcador: no reanudar correos sin reconciliar esa ventana
con el proveedor y el plan aprobado.

No volver a RC13 como si conservara el outbox o la semántica de envío manual
después del opt-in. El `Down` de la migración rechaza desmontar ante opt-in
vigente o evidencia nueva; no es un procedimiento de rollback operativo.
