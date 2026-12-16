# Recuperación local de Docker Desktop y WSL

Diagnóstico del 16 dic 2026 para [#206](https://github.com/fhamann79/hfpos/issues/206), bajo
[DEV-532](https://github.com/fhamann79/hfpos/issues/134). Base de verificación
`08ed3381e10a38758607f72bde6bc338ca0bbd49`, con
[CI](https://github.com/fhamann79/hfpos/actions/runs/49817456384) y
[Containers and recovery](https://github.com/fhamann79/hfpos/actions/runs/49817456376)
en verde. Este procedimiento es para el equipo local de desarrollo.

## Estado observado

| Componente | Versión comprobada |
|---|---|
| Windows 11 Home Single Language | 26H2, 26300.10251, canal general |
| WSL y kernel Linux | WSL 3.0.5, kernel en ejecución 6.18.58.1-microsoft-standard-WSL2 |
| Docker Desktop | 4.99.0, build 245822, Linux sobre WSL 2 |
| Docker Engine | 29.9.3 cliente y servidor, API 1.56 |
| Compose y Buildx | v5.7.0 y v0.38.1, con BuildKit v0.34.2 |

El hipervisor estaba activo. El host tiene 16 procesadores lógicos y unos
15,4 GiB de RAM instalada. WSL expuso unos 7,4 GiB de RAM y 2 GiB de swap sin
uso en la primera medición. Windows pasó de unos 4,3 GiB de memoria física
libre con Docker detenido a 1,9 GiB con Docker activo y cerca de 1 GiB
durante el smoke, en muestras puntuales. No se registró el evento 2004 de agotamiento de recursos en el
intervalo consultado. Ubuntu y `docker-desktop` son WSL 2. El arranque con
Windows de Docker Desktop estaba desactivado y no existía `.wslconfig` de
usuario. Se conservaron los valores existentes.

| Evidencia | Interpretación |
|---|---|
| El 16 dic Docker Desktop estaba detenido, ambas distribuciones WSL estaban paradas y faltaba `dockerDesktopLinuxEngine`. El arranque normal recuperó el motor. | Causa inmediata comprobada para la ausencia del pipe ese día. |
| El 14–15 dic el proxy interno de Docker devolvió 500 en `/grpc` tras plazos de 15 s. El día 15 también hubo `/_ping` cancelados y una salida con error de `vpnkit-bridge` en la distribución Docker. | Fallos locales históricos de comunicación con el backend. El 500 local y el [500 fiscal de RC12](FISCAL_RESILIENCE.md) corresponden a servicios distintos. |
| Windows registró reinicios no limpios (41/6008) y bugchecks, incluidos `0x50` a las 14:24 del 15 dic, `0x0A` y `0x21` entre el 14 y el 15 dic. El reinicio del 15 dic ocurrió después de los errores del proxy y después de las últimas escrituras observadas en los discos virtuales Docker. | Los reinicios son fallos del host comprobados. Driver, memoria y ruta de almacenamiento siguen siendo hipótesis. El orden temporal disponible no atribuye los reinicios a Docker. |
| `kmsg` de Docker registró errores de E/S el 11 dic. Windows registró varios eventos Disk 51 en otros números de dispositivo y un reset `stornvme` 129 el 14 dic. El único disco conectado durante la inspección era el NVMe de C: y figuraba saludable. | Señal de E/S para seguimiento. El estado actual del disco y esos registros no demuestran ni descartan una falla del NVMe o del VHDX. |
| Docker intentó actualizaciones en los días de la incidencia y seguía en 4.99.0. | Coincidencia temporal. La evidencia disponible no atribuye los fallos al instalador. |

El 16 dic sí aparecieron ocho respuestas 500 transitorias en
`/_ping` y `/grpc` durante el arranque y la parada controlada
(09:46–09:49, hora de Ecuador), y una salida de `vpnkit-bridge` al detener
Docker. El motor se recuperó y completó el smoke. No se reprodujeron el
bloqueo sostenido de WSL ni los reinicios inesperados. Los códigos de error
por sí solos no identifican el controlador o hardware responsable. Se
conservan los minidumps locales. Fuentes: [bugcheck 0x50](https://learn.microsoft.com/en-us/windows-hardware/drivers/debugger/bug-check-0x50--page-fault-in-nonpaged-area),
[eventos de almacenamiento](https://learn.microsoft.com/en-us/troubleshoot/windows-server/backup-and-storage/troubleshoot-data-corruption-and-disk-errors).

## Protección y decisión de versiones

Se copió `settings-store.json` a una carpeta local de la cuenta bajo
`%LOCALAPPDATA%\HfOne-local-ops` y se verificó SHA-256. La intervención
consistió en iniciar los componentes instalados y probar su recuperación
ordinaria. El repositorio de trabajo y sus cambios preexistentes quedaron
fuera de la intervención. Los cambios de este ticket se prepararon en un
worktree aislado.

C: tenía unos 41 GiB libres al inicio y unos 38 GiB durante la prueba. El disco de datos de Docker ocupaba 40,8 GiB y el
VHDX de Ubuntu 10,9 GiB, sin contar el disco interno de Docker y los repositorios.
La protección durante esta sesión fue por preservación y aislamiento.
Queda pendiente un respaldo completo con un destino externo existente y
capacidad holgada por encima de 52 GiB, más espacio para los repositorios y
configuraciones locales. Antes de una actualización o reparación material,
respaldar los repositorios con sus cambios sin publicar, registros de
configuración y datos locales en ese destino. Detener Docker completamente
antes de copiar `docker_data.vhdx` y exportar Ubuntu aparte con
`wsl --export Ubuntu <destino> --vhd` cuando esté inactivo. Si hay una base
local activa antes de la ventana, su propietario debe respaldarla con su
mecanismo normal y cerrarla limpiamente. Verificar tamaño y hashes de las
copias antes de tocar el original.
[Respaldo Docker](https://docs.docker.com/desktop/settings-and-maintenance/backup-and-restore/) ·
[Exportación WSL](https://learn.microsoft.com/en-us/windows/wsl/basic-commands).

WSL 3.0.5 era la publicación estable más reciente en Microsoft y supera el
mínimo de Docker (2.1.5). WSL 3.1.0 se publicaba como preliminar. Windows
26300.10251 pertenece al canal general de 26H2. El parche extraordinario
26300.10253 no aporta una corrección documentada para estos bugchecks. Docker
4.103.0 es una versión publicada más reciente. Su mejora de instrucciones
ante WSL sin respuesta no constituye una corrección demostrada del bloqueo
observado. Se conservaron las versiones y la configuración de recursos.
[Releases WSL](https://github.com/microsoft/WSL/releases) ·
[Historial de Windows](https://learn.microsoft.com/en-us/windows/release-health/windows11-release-information) ·
[KB5143899](https://support.microsoft.com/en-us/servicing/os/windows-11/2026/12/kb5143899-windows-11-24h2-25h2-26h2-update) ·
[Requisitos de Docker](https://docs.docker.com/desktop/setup/install/windows-install/) ·
[Notas de Docker](https://docs.docker.com/desktop/release-notes/#41030).

## Validación local

- Ubuntu ejecutó `uname -r` y `free -m`. Contaban con respuesta Engine,
  Compose y el builder local. El contexto del motor fue `desktop-linux`.
- Con cero contenedores activos, `docker desktop stop` seguido de
  `docker desktop start` recuperó el servidor en 70,3 s de extremo a extremo.
  Coincidieron los nombres de los 46 volúmenes antes y después.
- Se usó `deploy/compose/compose.smoke.yml` bajo un proyecto único con sus
  propios volúmenes y red. Se reutilizaron por digest las imágenes locales
  de backend y migrador con revisión `d5821ee47328802fbdebddebc36b037f6879604a`.
  Entre esa revisión y la base comprobada no cambiaron el backend, el
  frontend, los scripts de operación ni ese Compose. Pasaron PostgreSQL 16,
  aplicación de migraciones en la base descartable (66 listadas),
  `/health/ready` HTTP 200, login sintético de plataforma y listado autenticado
  de tiendas en el entorno vacío. Se usaron endpoints fiscales `.invalid`.
  La primera petición HTTP externa a `127.0.0.1` obtuvo 400 por hostname.
  El segundo intento usó `localhost`, permitido por el backend, y pasó.
  Se retiraron solo los recursos de cada prueba y quedaron los 46 nombres
  de volumen preexistentes. Alcance del smoke: backend y PostgreSQL;
  la web y una suite funcional completa quedaron fuera de este recorrido.

## Procedimiento ante recurrencia

1. Guardar el trabajo y anotar la hora local y el primer error. Verificar
   `wsl --list --verbose`, `docker desktop status` y
   `docker --context desktop-linux version`. Si Docker está detenido, ejecutar
   `docker desktop start --timeout 90` y comprobar que el servidor responde.
2. Si el pipe existe pero falla con 500 o el motor sigue sin responder, revisar
   el estado de trabajos activos. Con los trabajos terminados, detener Docker
   con `docker desktop stop --timeout 60` e iniciarlo una vez. Si falla también
   la ejecución en Ubuntu, cerrar primero todas las sesiones y cargas de WSL.
   Solo entonces, tras detener Docker, usar `wsl --shutdown`, comprobar
   `wsl -d Ubuntu --exec uname -r` y arrancar Docker de nuevo.
3. Si hay otro reinicio del host, E/S repetida o se pierde el acceso a un
   VHDX, interrumpir pruebas pesadas. Guardar las horas y códigos de los
   eventos 41, 1001, 6008, 51 y 129 y conservar los minidumps localmente.
   Priorizar copia externa y análisis local del minidump o diagnóstico del
   fabricante en una ventana acordada. Evitar reparar, compactar, purgar o
   reinstalar sobre la única copia. No compartir registros sin sanear.
4. Al terminar una sesión de laboratorio, detener Docker ordenadamente si
   ningún otro trabajo lo usa. Resource Saver en WSL reduce CPU en reposo,
   pero no apaga la VM compartida. Si persisten los cortes, usar primero las
   comprobaciones existentes de CI/Containers. Para sesiones interactivas,
   reutilizar un equipo disponible con Linux nativo, Docker Engine y Compose,
   checkout limpio y datos sintéticos. Una VM en el mismo Windows no aísla
   los reinicios del host. [Resource Saver en WSL](https://docs.docker.com/desktop/use-desktop/resource-saver/#resource-saver-mode-on-windows)
