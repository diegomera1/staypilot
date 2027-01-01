# StayPilot

**En desarrollo** · Demo local verificada · [English](README.md)

[Ver la demo local · 53 s](docs/demo.mp4) · [Subtítulos en español](docs/demo.es.vtt) · [English captions](docs/demo.en.vtt)

Recepción para hoteles pequeños y campings. Dos personas pueden consultar la misma habitación libre al mismo tiempo. PostgreSQL decide qué reserva se guarda incluso cuando ambas solicitudes llegan juntas.

![Calendario de la operación local](docs/images/calendar.png)

## Probar en local

Desde la raíz, con Docker, Compose y OpenSSL, ejecuta `bin/demo`. Abre [127.0.0.1:6211](http://127.0.0.1:6211) y elige **ES**. Si el puerto está ocupado, ejecuta `DEMO_PORT=6412 bin/demo` y usa el puerto 6412. La aplicación usa dos alojamientos inventados y cuatro perfiles de prueba. Cualquier persona que acceda a la demo puede elegir esos perfiles. Mantenla restringida al equipo local.

1. Elige una noche libre y un huésped. Revisa el precio y retén la habitación.
2. Simula el depósito del 30 %. La reserva cambia a confirmada. El comprobante muestra el saldo.
3. Cancela antes del ingreso. La habitación queda libre. Gerencia puede registrar la devolución por separado.
4. Cambia a recepción y luego al segundo alojamiento. Comprueba los permisos, el calendario y los datos visibles.
5. Para cerrar usa `bin/demo stop`. Se conserva el volumen. El archivo privado `.local/demo.env` contiene las claves locales generadas y debe quedar fuera de Git.

## Recorrido técnico

![Una habitación, dos solicitudes](docs/decision.es.svg)

Intenta reservar la misma habitación en dos sesiones. La consulta de disponibilidad es orientativa. PostgreSQL comprueba el intervalo de fechas en la transacción que guarda la reserva. La solicitud descartada recibe un conflicto y puede actualizar el calendario.

[Pruebas y resultados](docs/evidence.md) · [Guía de estudio](docs/study.md) · [Asistencia de IA](docs/AI-ASSISTANCE.md)

## Arquitectura y pruebas

React y TypeScript llaman a una API Rails del mismo origen. El servidor valida sesión, propiedad y rol. PostgreSQL protege el intervalo de fechas y la consistencia entre huéspedes, unidades y cobros. Las tarifas de cada noche se guardan como centavos enteros. La hora del alojamiento determina el día local.

Para desarrollo nativo, instala Ruby 3.4.13, PostgreSQL 18 y Node 24. Configura las variables de PostgreSQL para una instancia local aislada. Ejecuta los comandos de preparación del [README principal](README.md#development). `bin/check` ejecuta análisis, pruebas de Rails, Vitest, compilación, Playwright y comprobaciones del contrato. Las bases `staypilot_test` y `staypilot_browser_test` son desechables.

[Guía de estudio](docs/study.md) · [Evidencia](docs/evidence.md) · [API](contract/openapi.yaml) · [Participación de IA](docs/AI-ASSISTANCE.md)

El simulador funciona sin tarjeta ni cuenta de pagos. El adaptador de Stripe se probó con mensajes firmados localmente. La integración remota sigue pendiente. Los comprobantes son de demostración, sin validez fiscal. No hay publicación ni despliegue. La licencia MIT se aplica al código original.
