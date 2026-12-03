# Roadmap: del piloto a v1.0

Índice del [roadmap aprobado #127](https://github.com/fhamann79/hfpos/issues/127),
no un reemplazo. Su [consolidación del 18 de noviembre](https://github.com/fhamann79/hfpos/issues/127#issuecomment-6988173864)
es histórica. Corte: 3 dic 2026. Los issues gobiernan el alcance; comentarios
posteriores pueden actualizar estados de sus cuerpos históricos.

| Maestro | Entrega y dependencia | Estado reconciliado |
| --- | --- | --- |
| 526 [#128](https://github.com/fhamann79/hfpos/issues/128) | Preparación tenant, CSV e inventario inicial; inicio. | Integrado [#140](https://github.com/fhamann79/hfpos/pull/140) y [aceptado](https://github.com/fhamann79/hfpos/issues/128#issuecomment-5978101326). |
| 527 [#129](https://github.com/fhamann79/hfpos/issues/129) | Checkout recuperable, efectivo/vuelto y ticket interno; después de 526. | Integrado [#141](https://github.com/fhamann79/hfpos/pull/141) y [aceptado](https://github.com/fhamann79/hfpos/issues/129#issuecomment-5981558773). |
| 528 [#130](https://github.com/fhamann79/hfpos/issues/130) | Emisión autónoma y recuperación; después de 527. | Integrado [#142](https://github.com/fhamann79/hfpos/pull/142), cerrado y aceptado según #130. |
| 529 [#131](https://github.com/fhamann79/hfpos/issues/131) | Fiabilidad de operaciones críticas; después de 528. | Integrado [#143](https://github.com/fhamann79/hfpos/pull/143), cerrado y aceptado según #131. |
| 530 [#132](https://github.com/fhamann79/hfpos/issues/132) | Recuperación asistida e identidad HF One; después de 529. | Integrado [#144](https://github.com/fhamann79/hfpos/pull/144) y [aceptado](https://github.com/fhamann79/hfpos/issues/127#issuecomment-6001385292); no autoservicio por email. |
| 531 [#133](https://github.com/fhamann79/hfpos/issues/133) | Freeze, RC, recuperación y piloto después de 526–530; R4 separado. | [Cierre del piloto RC6](https://github.com/fhamann79/hfpos/issues/133#issuecomment-6502670493), no release estable. |
| 532 [#134](https://github.com/fhamann79/hfpos/issues/134) | Estabilizar con evidencia y preparar v1.0; después de 531. | Activo y abierto; #186 es solo documental. Ver [estado](PROJECT_STATUS.md). |
| 533 [#135](https://github.com/fhamann79/hfpos/issues/135) | Posventa de ticket, pagos mixtos y cartera; política de crédito previa. | Condicional, no activado; la nota de crédito no lo completa. |
| 534 [#136](https://github.com/fhamann79/hfpos/issues/136) | Devoluciones a proveedor y cuentas por pagar; usa 529, requiere política financiera. | Condicional, no activado; una recepción no crea deuda. |
| 535 [#137](https://github.com/fhamann79/hfpos/issues/137) | Unidades/conversiones, política de precios/descuentos y gestión consolidada; requiere contratos de stock, ventas y compras estables. | Parcial, maestro no activado: [adelanto autorizado y aceptado](https://github.com/fhamann79/hfpos/issues/137#issuecomment-6642480200) del alta/edición unificada [#167](https://github.com/fhamann79/hfpos/pull/167). Lotes #155/#156 y POS son alcances distintos. |
| 536 [#138](https://github.com/fhamann79/hfpos/issues/138) | Planes, prueba, renovación y gracia; modelo comercial aprobado antes de activar. | Condicional, no activado; plataforma/provisión no equivalen a suscripciones. |
| 537 [#139](https://github.com/fhamann79/hfpos/issues/139) | Más especies fiscales, solo si se demuestra necesidad y con fuentes vigentes; reutiliza 528. | Condicional, no activado; no promete todas las especies. |

Los cinco maestros pospiloto no son una cola ejecutable: requieren activación
expresa; 533–536 se apoyan en la estabilización o decisión explícita posterior,
537 depende de necesidad demostrada. La [evaluación de v1.0 aprobada](https://github.com/fhamann79/hfpos/issues/134#issuecomment-6804688658)
no aprobó trabajo nuevo, tag, publicación ni despliegue. Ver las excepciones
posteriores y acotadas en [decisiones](DECISIONS.md).
