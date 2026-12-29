# #193: privacidad, matrícula y regularización

[Alcance aprobado](https://github.com/fhamann79/hfpos/issues/193). R3.
[PR #208](https://github.com/fhamann79/hfpos/pull/208) integrado en [`7fa6381`](https://github.com/fhamann79/hfpos/commit/7fa63814ea5982a333cec320745998f8a4c91780). Fernando confirmó VALIDADO OK para el HEAD
`74e4f8c6b1c6c5acf917691a07f41185d288fec5` en el laboratorio sintético.
Alcance funcional completado y validado. La fase 2 conserva por separado los pendientes jurídicos y operativos.
Sin autorización de release ni de despliegue. Los [textos de trabajo](PRIVACY_LEGAL_DRAFTS.md) no son publicables.

## Fase 2: decisiones y límites

El 29 de diciembre de 2026 Fernando aprobó las decisiones operativas del paquete privado del 24 de diciembre. Los términos, la política y el acuerdo de encargo consolidados permanecen en el expediente privado. Completar allí la identificación, domicilio y canales. La asesoría ecuatoriana debe validar los textos exactos, bases, plazos y garantías antes de solicitar autorización de publicación.

- Oferta individual para planes mensuales, anuales, promocionales u otros. La oferta fija precios, descuentos, periodicidad y condiciones. La modalidad comercial no activa un módulo de suscripciones.
- Soporte de lunes a viernes, 09:00–17:00 Ecuador. Acuse en un día hábil como objetivo operativo, sin garantía contractual. Derechos e incidentes conservan sus plazos legales. Revisar las obligaciones de registro, riesgos, impacto y delegado según el tratamiento efectivo de la persona natural.
- Calendario objetivo sujeto a validación jurídica y acreditación de ejecución. Cuentas mientras dure el acceso, datos prescindibles durante 30 días tras el cese, registros de seguridad 90 días desde el evento, soporte seis meses desde el cierre, derechos e incidentes dos años desde el cierre, evidencia contractual durante la relación y cinco años después. Los comprobantes alcanzados siguen su plazo fiscal. Documentar excepciones y responsables. La rotación de respaldos elegibles tras 30 días completos tiene alcance propio.
- Preparar la entrega hasta diez días hábiles antes del cierre como objetivo interno. Verificar instrucción, formatos, entrega, cierre de accesos y supresión por empresa. Aplicar los plazos legales específicos, documentar excepciones y evitar reintroducir datos eliminados al restaurar. Ver [capacidades pendientes](BACKLOG.md). La política objetivo no acredita automatización ni exportación integral.
- Mantener proveedores actuales. El expediente acredita el DPA de alojamiento formalizado y el cierre de la consulta sin respuesta sustantiva, el DPA de correo obtenido y la documentación de red y respaldo recopilada. Revisar cobertura de subencargos, jurisdicciones, accesos, finalidades propias y garantías por flujo. Las regiones indicadas no acreditan todos los accesos. No reabrir consultas ni contratar servicios adicionales.
- Antes de incorporar terceros, acreditar cobertura y ejecución de los procedimientos indispensables. Las mejoras opcionales y el desarrollo técnico independiente pueden seguir su planificación. La aceptación de #208 no autoriza la activación real.

## Responsabilidades y operación

- HF One es operada por Fernando como persona natural. HFSISTEMAS identifica
  su comercio, no una contraparte jurídica distinta. Plataforma solo registra
  operación propia si verificó la coincidencia de identidad y rol efectivo y
  coincide con el RUC del operador verificado en la configuración privada
  `Privacy:VerifiedOperatorRuc`. Sin ese valor no puede usar esa excepción.
  No se infiere identidad, elegibilidad ni dispensa desde RIMPE. No se registra
  una firma contractual ficticia; sí el aviso y su constancia.
- Cada comercio define sus fines, bases, conservación, destinatarios y canal de
  derechos. HF One actúa por instrucciones al tratar datos por cuenta del
  comercio; para administración de sus propias cuentas, soporte, seguridad y
  otros fines propios, analiza por separado su rol, base y aviso.
- La asesoría ecuatoriana debe validar textos, inventario por finalidad, plazos,
  proveedores/subencargados, transferencias, reparto de responsabilidades y
  procedimientos antes de autorizar la primera publicación real. No cargar
  ejemplos, plantillas sin completar o expedientes personales en GitHub.

## Primera matrícula: tres etapas

Antes de recoger datos, compartir la política aplicable por un canal apropiado.
En **Plataforma → Documentos de privacidad**, publicar únicamente los textos
reales aprobados, con versión y referencia jurídica. Se publica sin despliegue:
la versión queda vigente inmediatamente. Plataforma puede abrir y descargar
versiones anteriores; el enlace público del login solo expone la política.
En el laboratorio aislado se usan textos sintéticos; no se siembran ni
se trasladan a entornos reales.

1. **Plataforma: matricular.** En **Empresas → Matricular empresa**, responder si
   el administrador inicial está facultado. Si sí, reutilizar sus datos. Si no,
   registrar una cuenta distinta y exclusivamente contractual. Verificar
   identidad y facultad y registrar una referencia al expediente restringido
   en la misma transacción de alta. **Activación pendiente** no es suspensión.
   Elegir acuerdo de tratamiento no aplicable solo con una referencia de
   revisión; se aceptan los términos, sin inventar constancia de encargo.
   El resultado idempotente no reemite secretos ni modifica credenciales:
   el registro de aprovisionamiento guarda los datos de alta, no contraseñas
   ni hashes. Si son personas distintas, las dos contraseñas provisionales de
   esa misma solicitud deben ser diferentes.
2. **Representante: establecer contraseña y revisar.** Entregar cada
   contraseña provisional por un canal previamente verificado, a su
   destinatario, sin almacenarla en el expediente. En **Completar
   matriculación contractual**, la persona elige y confirma su contraseña
   nueva. Si las cuentas son distintas, el administrador también cambia la
   suya, pero no tiene acceso a los documentos contractuales. Tras guardar,
   el resultado autenticado muestra al administrador que su parte está hecha
   y que debe esperar activación; solo el representante continúa a documentos.
   Cada entrega se
   verifica por separado. El cambio y la reemisión validan solo la credencial
   de la cuenta afectada e invalidan solo su versión de sesión; el sistema no
   compara contraseñas privadas entre cuentas. El representante
   revisa empresa, RUC, versión, vigencia y documentos completos descargables.
   La **aceptación contractual** y la **recepción de política** son acciones
   distintas; la segunda no es consentimiento. El servidor registra actor,
   hora UTC, representación y versión. La matrícula no emite token ni
   sesión comercial. Las confirmaciones de la primera matrícula quedan
   pendientes de acreditar hasta verificar la entrega.
3. **Plataforma: verificar y activar.** En **Matrícula y privacidad**, revisar
   los requisitos y su responsable. **Siguiente paso** indica si hay que
   esperar a una de las cuentas, confirmar identidad y entrega o activar.
   Las reemisiones, revocaciones y cambios de representante se abren solo
   cuando hacen falta. Para confirmar entrega, comprobar
   directamente que la persona verificada estableció su propia contraseña y
   registrar solo la referencia de la comprobación. El servidor exige
   representación vigente, versión vigente, constancias, entrega verificada
   y contraseña propia del administrador antes de activar, bajo el mismo
   bloqueo de empresa. Un usuario exclusivamente contractual no puede
   iniciar sesión comercial, solicitar recuperación operativa ni recibir
   permisos por administración de usuarios, aun tras activar o revocar la
   facultad. Se conserva la historia; una reactivación no fuerza regularización.

Ante un problema de entrega, verificar nuevamente identidad y facultad antes
de reemitir acceso del representante: se sustituye la clave provisional y
la revisión de representación, sin borrar evidencia previa. La cuenta
exclusivamente contractual usa esa vía también después de activar; una
cuenta comercial en una empresa ya activa usa su recuperación habitual.
Si el administrador es una persona distinta, su reemisión es independiente,
queda auditada y vuelve a exigir que establezca su contraseña antes de activar.
Al cambiar representante se conserva la evidencia histórica y el nuevo
representante debe acreditar su entrega antes de confirmar en un comercio
operativo. El proceso no sustituye la verificación de identidad ni es una
firma cualificada.

**Incidente observado en el laboratorio anterior (UTC).** A las 22:09:30 y
22:10:00, el establecimiento de contraseña devolvió `401`; después de la
reemisión (22:11:56), devolvió `204` (22:12:34). La revisión volvió a
devolver `401` dos veces. Tras la segunda reemisión (22:20:59), el nuevo
cambio devolvió `204` (22:21:30). La revisión devolvió `409` antes de
verificar la entrega y `200` tras la verificación de las 22:22:10; la
confirmación devolvió `204`. El `401` es deliberadamente opaco: puede
indicar credencial no válida o falta de elegibilidad, no distingue un hash
incorrecto de una representación no vigente. La causa histórica exacta no
se puede inferir de esos registros, que correctamente no contienen secretos.
El `409` correspondió al bloqueo previsto del flujo anterior.

**Segunda validación de FERRETERÍA DEMO 208.** La entrega respondió `204`
a las 17:25:20 UTC; revisar devolvió `401` desde las 17:25:32 y los nuevos
intentos de entrega devolvieron `401` entre 17:26:26 y 17:36:04. Tras una
reemisión, hubo una entrega exitosa a las 17:43:47 y activación a las 17:47:13.
Es compatible con reutilizar una clave provisional ya consumida y dirigir al
administrador no representante a revisión; los registros no identifican al
actor del POST anónimo ni prueban la causa original exacta.

## Avisos del comercio, usuarios y compradores

En **Privacidad**, `PRIVACY_NOTICE_MANAGE` permite publicar y
`PRIVACY_EVIDENCE_READ` permite consultar las constancias de la propia empresa.
El nombre comercial o razón social se propone a partir de la empresa;
el canal público se introduce y confirma explícitamente. El asistente distingue
datos del negocio, actividades con clientes, actividades con usuarios internos y
revisión/publicación. Completar por audiencia
las finalidades elegidas, base y conservación de cada una, categorías/origen,
destinatarios, transferencias y demás información aplicable. Las sugerencias
no son selecciones automáticas, un plazo universal ni asesoría individual.
El comercio responde por sus envíos y accesos desde el exterior. Un sí exige
países y medidas confirmados. La infraestructura del servicio se documenta
por separado. El [registro de ejecución humana](../r4-human-execution-handoff-2026-10-09.md)
acredita históricamente un VPS Contabo, Cloudflare y un destino R2 para respaldo.
El [plan de alojamiento](../pilot-hosting-runbook.md) indicaba US East como
preferencia. El expediente privado posterior recoge las regiones indicadas por servicio. Estos registros históricos no acreditan todos los destinos del tratamiento,
el acceso de soporte, la ruta del respaldo, proveedores vigentes ni garantías
jurídicas. HF One debe verificar y aprobar ese inventario, incluidas las
retenciones, finalidades y medidas, antes de publicar los textos reales. El
asistente no pide al comercio completar esa información de HF One.
La información complementaria solo es obligatoria para una actividad particular.
En particular, no se aplica un período tributario a datos ajenos al comprobante.

El panel muestra el estado de configuración y la versión vigente como datos
separados. Guardar, previsualizar usuarios y compradores, comprobar que el segmento
público no contiene información interna o datos personales no destinados a
divulgación y publicar expresamente. Tras una publicación confirmada por el
servidor, el asistente termina y muestra la versión, la fecha y ambos accesos. Una publicación guarda ambos textos
renderizados e inmutables; un nuevo borrador no modifica el enlace ni la
versión vigente. Entregar el enlace público vigente en web, mostrador o un QR
impreso generado a partir de él; ofrecer copia en papel cuando corresponda.
Dar información antes o al recoger datos: el enlace publicado no acredita por
sí solo su entrega. No capturar consentimiento ni sumar pasos a ventas o caja.

Nuevos usuarios y usuarios existentes consultan y confirman por sí mismos el
aviso vigente del comercio y la política aplicable de HF One. La fecha es la
real de la acción, nunca la de matriculación ni la de un proceso por lotes.
No se generan constancias por importar, asignar un rol, leer la campana ni
iniciar sesión. La campana consulta registros pendientes de su destinatario e
información de su empresa; la lectura solo cambia el contador. La primera
activación se muestra en el flujo limitado y Plataforma, no como una nueva
barrera en una sesión operativa.

## Regularización y atención

1. Comunicar el proceso a administradores por los canales existentes y registrar
   el hito en Plataforma. Objetivo operativo: 30 días desde esa comunicación,
   no plazo legal, suspensión automática ni aceptación retroactiva. Preparar
   primero la política y documentación válidas; lo no publicado sigue
   pendiente.
2. El administrador configura y publica los avisos y revisa las constancias.
   La campana distingue el contrato o el caso propio del avance de los usuarios;
   que todos reciban el aviso no vuelve vigente el contrato. En operación,
   la rotación de credenciales no invalida un contrato ya registrado para
   la versión vigente. No desactivar
   empresas ni condicionar ventas/facturas por falta de evidencia.
3. Usar el canal informado para derechos e incidentes. Verificar identidad
   proporcionalmente, derivar al responsable correcto, registrar fecha,
   alcance, resolución y plazos legales aplicables en un expediente restringido.
   No brindar accesos cruzados, registrar secretos ni borrar archivos sujetos
   a conservación. El encargado asiste al responsable y canaliza avisos de
   incidente conforme al acuerdo. No hay portal de derechos en este alcance.

## Impacto operativo y barreras

- El delta requiere backend, web y dos migraciones EF aditivas aplicadas en
  una única ejecución: `AddTenantPrivacy` y `RefinePrivacyEnrollment`. Las tablas
  nuevas no inventan firmas, constancias ni estado previo. Los roles ADMIN
  reciben los dos permisos de privacidad. Solo cuando cambia su autorización
  se incrementa su versión de rol: **esas sesiones ADMIN deberán iniciar
  sesión una vez**. Avisar y planificar una ventana. No se invalidan JWT de
  CASHIER por el cambio ni se bloquean operaciones por evidencia faltante.
- La migración toma bloqueos acotados conforme al patrón de RBAC anterior.
  Preparar corte según [#201](../deployment-runbook.md#operacion-supervisada-201),
  respaldo externo y verificado, identificación de versiones, contención,
  una ejecución EF y validación privada antes de apertura autorizada. Sin Down:
  destruir evidencia no es recuperación. Si se compromete EF y falla el
  arranque, detener y reconciliar, preservando registros; cualquier retorno
  de aplicación requiere compatibilidad acreditada y autorización. No asumir
  que un backend anterior respeta el nuevo bloqueo de primera activación.
- No cambia SMTP, SRI, caja, venta ni inventario. No usar factura o correo
  real para el smoke. No incluye notificaciones manuales ni alertas operativas.

## Recorrido de referencia para validación sintética

1. En Firefox y Chromium, entrar en Privacidad y abrir el asistente de avisos.
   Editar ambas audiencias, previsualizar, guardar y publicar. Comprobar que
   no se bloquea y que historial y enlace público muestran la versión exacta.
   Marcar un aviso de la campana como leído (bandeja opaca) y verificar que
   sigue pendiente hasta la constancia individual.
2. Desde los enlaces del login, recorrer las tres etapas para dos altas
   ficticias: administrador representante y representante distinto. Usar
   las contraseñas de la provisión, sin reemitirlas. Completar versión,
   descarga, aceptación y recepción; verificar la entrega antes de activar.
   En el segundo caso, comprobar el bloqueo hasta que el administrador
   cambie su contraseña. Tras activar, el representante distinto solo
   accede a la matrícula y no al login operativo.
3. Verificar en Plataforma el historial documental, la opción de cambio y
   revocación del representante y el mensaje de primera activación.
   Comprobar que usuarios existentes pueden operar sin regularizar y que
   solo el comercio correcto ve su borrador, historial y constancias.

Pruebas PostgreSQL, revisión independiente y CI del HEAD completan la
evidencia, no sustituyen esta aceptación.
