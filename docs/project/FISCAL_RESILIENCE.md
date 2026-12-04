# Resiliencia fiscal de factura: #185 (R3)

Alcance aprobado en [#185](https://github.com/fhamann79/hfpos/issues/185#issuecomment-7393806331),
base `3279c37a876f48c0d401ef59823e77624507383d`. Implementación integrada por
[#188](https://github.com/fhamann79/hfpos/pull/188) en
[`0592510`](https://github.com/fhamann79/hfpos/commit/0592510b7fa996e7f96d9054d412096e3171cb7e).
El backend se [desplegó con RC13](https://github.com/fhamann79/hfpos/issues/134#issuecomment-7415185457),
sin migraciones. #185 sigue abierto por el HTTP 500 de RC12 cuyo origen no se
pudo atribuir al SRI final ni a un intermediario.
Se conserva la [recuperación extraordinaria manual](../testing/fiscal-reception-recovery.md).

## Evidencia, acción y STOP

| Estado / evento | Qué demuestra | Acción automática / condición STOP |
| --- | --- | --- |
| Reserva o fallo local **antes** de admitir recepción | Sin marcador ni evidencia histórica, el POST no está autorizado en ese flujo. | Conservar la recuperación existente del claim vencido y de fallos locales transitorios antes de la admisión. Validar de nuevo tenant, delegación, contexto y comprobante. Detener por política, identidad o cupo. |
| Admisión durable; caída antes de saber si hubo despacho | `ReceptionStartedAt` protege el punto de no retorno; una caída no prueba si el POST llegó a salir. | Reclamar como recepción incierta y solo consultar. No limpiar el marcador ni reutilizarlo para otro POST. |
| HTTP 3xx/500 con o sin Fault, DNS/conexión/TLS, reset, EOF, timeout o cancelación tras admisión | El diagnóstico local no prueba que el comprobante no se transmitió ni identifica al emisor final del error. | No seguir redirecciones HTTP del cliente fiscal. Sin reintento de recepción ni fallback al flujo extraordinario. Consultar por clave; si no hay evidencia terminal compatible, pasar a atención al agotar el cupo. |
| `RECIBIDA` ordinaria | Recepción informada, no autorización. | Conservar el circuito ordinario de autorización, no reenviar. |
| Consulta sin registros, 99 de validez, respuesta genérica o un pendiente no contradictorio | Estado de la consulta, no inexistencia fiscal ni permiso de recepción. | Mantener el estado fiscal y consultar dentro del presupuesto. No agregar consulta automática de validez. |
| 43 (clave registrada) o 70 (procesamiento) sin evidencia terminal incompatible | Hay evidencia para consultar, no permiso de reenviar. | Consulta acotada. Un 43 no reemplaza la prueba de identidad para conciliar; 70 junto con un resultado terminal se considera contradictorio. |
| 45, resultado terminal no verificable, o respuesta múltiple con señal terminal | No hay un resultado único que se pueda aplicar al original. `PENDIENTE` y `AUTORIZADO` juntos son contradictorios en ambos órdenes, incluso tras `RECIBIDA`. | STOP: atención manual, sin aplicar el primer registro, cambiar el estado fiscal ni reenviar. 45 conserva su barrera existente de reanudación. |
| Autorización o rechazo verificable de recepción incierta | Un registro inequívoco de autorización, para la clave y ambiente originales, con el mismo XML firmado y número conforme; sin señal contradictoria. | Aplicar el resultado y cerrar solo si el lease/fence, la identidad operativa y el comprobante siguen vigentes en la escritura. No degradar autorizados ni reabrir rechazos definitivos. |
| Se perdió el fence, cambió la identidad o se agotó el cupo | El proceso no puede escribir el resultado o no queda una admisión automática. | Sin constancia de resultado de un dueño obsoleto. Al vencer un último lease, atención manual sin claim número 13. Solo un `Resume` manual autorizado renueva el presupuesto, no habilita reenvío de una recepción incierta. |

No se identificó un fallo de transporte **posadmisión** cuya frontera de no
despacho sea demostrable extremo a extremo. La categoría .NET describe lo
observado, no descarta fallback/reintentos internos ni el papel de un proxy.
No se agregó reintento de POST. Un reenvío autónomo por incertidumbre sigue
fuera de alcance: ni la doble ausencia ni una espera fija resuelven carreras
de visibilidad, respuestas contradictorias o una solicitud original tardía.
Ante indisponibilidad, no se garantiza una nueva recepción.

## Límites y diagnóstico

- Presupuesto durable existente: 12 reservas automáticas por activación, compartidas
  entre firma, recepción y consultas; el crash consume su reserva. `Resume`
  continúa siendo una decisión manual con permiso, no un reset del trabajador.
- Lease/fence por documento: dos minutos; espera exponencial existente
  `min(900, 5 * 2^min(8, AttemptCount))` segundos para reprogramaciones.
  Timeout HTTP por defecto de 30 s; la espera no es un umbral fiscal. Sin jitter
  nuevo, segunda consulta automática, barrido histórico ni resurrección masiva.
- Un trabajo concurrente por instancia del worker (`ClaimBatch(1)`, pausa
  existente de 2 s), no un límite global ni por tenant. Las réplicas pueden
  trabajar sobre documentos distintos. No se aumenta el paralelismo ni se
  garantiza equidad bajo una cola grande; reevaluar si se aumenta la escala.
- Los campos del evento de transporte registran operación, modalidad (directa, delegada o
  extraordinaria), fase, ambiente, duración, HTTP cuando se conoce, categoría
  de error de transporte, timeout/cancelación y categoría SOAP permitida.
  No contiene claves, XML, cuerpos SOAP, texto de faults, excepciones, URLs ni
  identidad de personas, documentos o tenants. Se puede contar por categorías;
  es telemetría de transporte, no una constancia de autorización. Publicar
  solo agregados de esos campos: el contexto HTTP general de la aplicación
  sigue siendo interno. La auditoría fiscal existente conserva sus controles.
- Se mantiene la lectura HTTP con búfer y un único timeout para la operación.
  Si la lectura del cuerpo falla antes de que `HttpClient` entregue la respuesta
  (por ejemplo, un HTTP 500 con cuerpo truncado), el estado HTTP y el Fault
  pueden no estar disponibles. Registrar solo lo observado; sigue siendo
  recepción incierta, no prueba de que el POST no salió.
- Sin cambios de API, esquema, permisos, numeración, stock, caja ni requisitos
  para el reenvío extraordinario manual. El ajuste del cliente HTTP compartido
  también evita seguir redirecciones fiscalmente para las llamadas directas.

## Fuentes y límites

Fuentes verificadas por el coordinador el 3 de diciembre de 2026:
[Ficha técnica SRI Offline 2.34 (julio 2026), §§7–8 y 12](https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar/f8d9bb36-5632-4f96-b463-b9265b55338c/FICHA%20TE%CC%81CNICA%20COMPROBANTES%20ELECTRO%CC%81NICOS%20ESQUEMA%20OFFLINE%20Versio%CC%81n%202.34.pdf),
[Resolución 14](https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar?id=137046a6-787c-47fb-a2d7-176595d292dc&nombre=NAC-DGERCGC25-00000014.pdf)
y [reforma 17](https://www.sri.gob.ec/o/sri-portlet-biblioteca-alfresco-internet/descargar?id=e98fc8a6-299e-4ea9-8de7-2f6c70dbb4f5&nombre=NAC-DGERCGC25-00000017.pdf).
La obligación de transmisión inmediata rige desde el 1 de enero de 2026.
La ventana descrita desde `RECIBIDA` no es un umbral de reenvío. El 70
excluye el reenvío durante procesamiento; el 99 exacto informa solo esa
consulta de validez. Las fuentes no garantizan ejecución remota exactamente una vez.

El ejemplo de rechazo de autorización de §7.2 usa `RECHAZADO` y omite
`numeroAutorizacion`. Solo en la factura delegada se reconoce junto con
`NO AUTORIZADO`: se exige un registro único de la clave y ambiente esperados,
XML firmado original y ausencia de contradicción, aun con recepción confirmada.
Si `RECHAZADO` incluye número, debe coincidir; el requisito de número de la
autorización probada no cambia. El estado interno del rechazo es
`NO AUTORIZADO` y la respuesta auditada conserva el valor original.
No cambia la interpretación de las notas de crédito ni de las consultas manuales.

## Validación Humana Pre-Merge

**VALIDADO OK:** Fernando reportó 19/19 pruebas exitosas, 0 fallidas y 0
omitidas, en los cinco grupos del recorrido sintético sobre el HEAD
`1133ff609239c04fdeb0dce033fdc5f01d409770`. Ver
[aceptación registrada](https://github.com/fhamann79/hfpos/pull/188#issuecomment-7394711114)
y [revisión independiente B0/M0](https://github.com/fhamann79/hfpos/pull/188#issuecomment-7394441590).
Se conserva el procedimiento para regresiones, no como validación pendiente.

Un solo recorrido sintético a cargo de Fernando, en PostgreSQL desechable y
con SRI simulado. Sobre el HEAD candidato y sin coexistir con otra prueba en
la misma DB, ejecutar en conjunto los casos cuyos nombres empiezan con
`Delegated_reception_failure_keeps_original`, `Contradictory_terminal_authorization`
y `Expired_final_claim_stops`. Comprobar: (1) un HTTP 500 deja un solo POST y
una consulta vacía no crea otro; (2) la evidencia tardía compatible concilia
el mismo número, clave y XML, pero una terminal incompatible lleva a atención;
(3) el último lease vencido no produce una reserva extra y el `Resume`
manual solo reabre consultas si hubo recepción admitida. Revisar el evento
sanitizado y que la auditoría pertenezca al comprobante original.
Incluir también un `RECHAZADO` verificable y otro no verificable, y ambos
órdenes de la respuesta múltiple; ninguno debe crear otro POST.
La salida detallada muestra solo recuentos, estados y categorías sintéticas:

```powershell
dotnet test backend/Pos.Backend.Api/Pos.Backend.Api.Tests/Pos.Backend.Api.Tests.csproj --configuration Release --filter 'FullyQualifiedName~Delegated_reception_failure_keeps_original|FullyQualifiedName~Contradictory_terminal_authorization|FullyQualifiedName~Expired_final_claim_stops|FullyQualifiedName~Delegated_official_rejection|FullyQualifiedName~Delegated_multiple_records' --logger 'console;verbosity=detailed'
```

Usar SDK .NET 10 y configurar `HF_POS_TEST_CONNECTION_STRING` para el
PostgreSQL desechable del recorrido. La aceptación de este PR no autoriza
publicación, despliegue ni reenvío extraordinario autónomo.
