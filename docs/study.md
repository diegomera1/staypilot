# Guía de entrevista de Diego · StayPilot

## El problema en un minuto

Dos recepcionistas pueden ver una habitación libre al mismo tiempo. El navegador consulta disponibilidad para orientar al operador. Cuando se guarda una retención, PostgreSQL decide si hay una ocupación incompatible. La retención da tiempo para registrar un depósito y vence si no se confirma. Una devolución se contabiliza por separado para que cancelar no implique que el dinero ya se devolvió.

## Recorrido de lectura

1. Abre `api/config/routes.rb` y sigue `POST /api/v1/bookings`. Identifica cuándo se exige iniciar sesión y qué determina la propiedad activa.
2. Lee `app/models/command.rb` dentro de la API. Dibuja dos solicitudes iguales y otra con el mismo identificador pero fechas distintas. Localiza la transacción que también guarda el resultado.
3. En `app/services/stay.rb` calcula a mano tres noches de USD 50. Verifica 15.000 centavos de total y 4.500 de depósito. Compara redondear por noche con redondear una vez.
4. Abre `db/migrate/20261231230200_protect_room_occupancy.rb`. Explica `[entrada, salida)` y la combinación de igualdad con el operador de solapamiento. Revisa por qué se libera la retención vencida antes de insertar.
5. Sigue la reserva desde `web/src/EntryForms.tsx` hasta `web/src/Reservation.tsx`. Encuentra cómo se mantiene la clave de un reintento y cómo se impide imprimir un saldo viejo.
6. Revisa `app/services/billing/receive_event.rb` y las pruebas firmadas de `test/integration/stripe_test.rb`. Identifica qué información debe coincidir antes de reconocer un depósito.

## Ejercicios para hacer personalmente

- **Precio mínimo.** Escribe primero una prueba para un nuevo mínimo de depósito de USD 10 sin superar el total. Cambia la cotización, la explicación de la interfaz y la prueba del comprobante.
- **Disponibilidad.** Añade una fecha de mantenimiento a una habitación. Decide si conviene crear una tabla de bloqueos o un único registro de ocupación que cubra reservas y mantenimiento. Diseña una carrera que pueda romper tu propuesta.
- **Depuración.** En una rama local, reproduce el caso del saldo obsoleto retrasando el segundo GET del comprobante. Identifica qué parte del problema pertenece a la base y cuál a la caché. Deja el bloqueo de impresión activo.
- **Permisos.** Cambia un usuario de gerencia a recepción mientras conserva una sesión abierta. Escribe una prueba que demuestre que la siguiente petición pierde acceso a reembolsos.

## Preguntas probables

| Pregunta | Elementos que deberías explicar sin memorizar |
| --- | --- |
| Why is a unique room ID insufficient? | Una habitación admite muchas reservas compatibles. La restricción debe comparar intervalos y estados. |
| What happens if the client times out? | Diferencia entre la clave del comando, el ID de la operación financiera y el ID del evento externo. |
| Why is the provider called outside the transaction? | Una llamada remota extiende los bloqueos y puede tener un resultado incierto. El estado pendiente permite identificar y reconciliar el intento. |
| Could two companies share data by changing a URL? | La sesión fija la membresía, las consultas parten de la propiedad y las claves compuestas protegen el modelo. |
| What did you verify personally? | Separa el código generado por Codex, la evidencia automatizada y los ejercicios que ya puedas explicar o implementar por tu cuenta. |

## Ensayo en inglés

“A front desk needs to hold inventory before a deposit arrives. The check-out date is exclusive, so a guest can leave on the day another arrives. The database rejects overlapping active stays. A late deposit goes to review and never takes a room away from a replacement guest.”

Ensaya con el calendario abierto. Di claramente que el proyecto está en desarrollo y que las pruebas de Stripe son locales. Registra tu propio cambio, sus pruebas y sus límites en [el registro de participación](AI-ASSISTANCE.md).
