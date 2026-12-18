# #193: privacidad, matrícula y regularización

[Alcance aprobado](https://github.com/fhamann79/hfpos/issues/193). R3. Pendiente de
revisión independiente, CI y una aceptación humana pre-merge. No habilita
producción. Los [textos de trabajo](PRIVACY_LEGAL_DRAFTS.md) no son publicables.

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

## Primera matrícula

1. Antes de recoger datos, compartir la política aplicable por un canal
   apropiado. Plataforma publica el conjunto de textos previamente aprobado,
   con versión y referencia jurídica. La política publicada puede consultarse
   desde el login; ni términos ni acuerdo se exponen en su endpoint público.
2. Usar Empresa en Plataforma para provisionar. Estado **Activación pendiente**:
   es distinto de Suspensión. El login operativo no emite token. Designar a
   la persona activa verificada usando una referencia opaca al expediente
   restringido; ser ADMIN por sí mismo no atribuye representación.
3. Coordinar entrega por canal seguro. En **Matriculación contractual**, el
   representante usa la contraseña inicial para establecer su contraseña propia;
   no comparte la nueva contraseña. No se emite token, cookie de sesión ni
   acceso operativo. Plataforma verifica la entrega fuera de banda por un
   canal previamente acreditado y registra solo la referencia, sin guardar
   secretos, copias de identidad ni el soporte en HF One. Conocer la contraseña
   provisional o cambiarla sin esa verificación no permite aceptar documentos.
   El control presume un operador autorizado que realiza la verificación; no
   sustituye la comprobación de identidad ni es una firma cualificada.
4. Si se pierde la contraseña antes de la primera activación, Plataforma
   verifica nuevamente identidad y facultad por el canal acreditado y
   registra una referencia restringida al reemitir una provisional nueva.
   Entregarla por canal seguro, sin registrarla en el expediente. Se revoca
   la credencial y la revisión de representación anterior; sus documentos y
   constancias permanecen en el historial, pero no habilitan la primera
   activación. Repetir entrega, custodia verificada y confirmaciones con la
   revisión nueva. En empresas ya activadas se usa la recuperación habitual.
5. El representante reautentica y revisa los textos exactos. Registra por
   separado **aceptación contractual** (términos y encargo) y **recepción de
   política** (no consentimiento). Confirmación con versión y representación
   revisadas. Se conserva actor, empresa, fecha UTC y versión. Si cambia la
   versión o la custodia antes de activar, se debe revisar la vigente. Una
   nueva entrega conserva íntegra la revisión anterior y sus firmas; una
   revocación no reescribe la evidencia histórica.
6. Plataforma usa la activación existente. El servidor revalida sesión,
   representación, custodia y evidencias bajo el mismo bloqueo de empresa
   que controla el cambio de estado. Suspender/reactivar un comercio ya
   operativo no activa este requisito de primera matrícula.

## Avisos del comercio, usuarios y compradores

En **Privacidad**, `PRIVACY_NOTICE_MANAGE` permite publicar y
`PRIVACY_EVIDENCE_READ` permite consultar las constancias de la propia empresa.
El nombre comercial o razón social se propone a partir de la empresa;
el canal público se introduce y confirma explícitamente. Completar por audiencia
las finalidades elegidas, base y conservación de cada una, categorías/origen,
destinatarios, transferencias y demás información aplicable. Las sugerencias
no son selecciones automáticas, un plazo universal ni asesoría individual.
En particular, no se aplica un período tributario a datos ajenos al comprobante.

Guardar, previsualizar usuarios y compradores, comprobar que el segmento
público no contiene información interna o datos personales no destinados a
divulgación y publicar expresamente. Una publicación guarda ambos textos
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

- El delta requiere backend, web y una única migración EF aditiva. Las tablas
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

## Única validación humana pre-merge (sintética)

Con Plataforma, dos comercios y dos usuarios de laboratorio: matricular un
comercio nuevo, comprobar que no opera, designar sin usar ADMIN como facultad,
realizar entrega y verificar custodia. Confirmar documentos por separado,
activar y comprobar acceso. En un comercio ya operativo, abrir la campana,
marcar como leída una acción y comprobar que sigue pendiente. Preparar un
borrador, elegir finalidades y bases de forma explícita, publicar, consultar
versión histórica y enlace público, y confirmar el aviso con un usuario sin
permisos de publicación. Verificar que la segunda empresa no ve esas pruebas y
que la regularización no interrumpe la operación. Revisión del cambio y
pruebas PostgreSQL/CI completan la evidencia, no sustituyen esta aceptación.
