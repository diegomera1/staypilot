# Service map

| Location | Responsibility |
| --- | --- |
| `api/config/routes.rb` | REST surface and the separate webhook receiver |
| `api/app/controllers/application_controller.rb` | Session lookup, property boundary, CSRF, JSON errors and command keys |
| `api/app/services/stay.rb` | Local dates, 1-30 nights, nightly overrides and round-half-up deposit |
| `api/app/services/bookings` | Room locks, occupancy, cancellation, arrival and departure |
| `api/app/services/billing` | Simulator, optional sandbox and event processing |
| `api/app/models/command.rb` | Command history and replay |
| `web/src/Calendar.tsx` | Keyboard-operable date and room grid |
| `web/src/EntryForms.tsx` | Server-quoted holds, guests and inventory |
| `web/src/Reservation.tsx` | Payments, refunds, state transitions and printable receipts |
| `web/src/transport.ts` | CSRF, idempotent retry, account changes and cache segregation |

## Routes

All paths below have prefix `/api/v1`. See the [OpenAPI file](../contract/openapi.yaml) for types and response schemas.

- `GET /session` is public. It gives a CSRF token. `POST /session` rotates the token and `DELETE /session` revokes server access. Use `application/json` and send an empty object for an action with no fields.
- `GET /rooms` and `GET /guests` list scoped records. `POST /rooms` and `PATCH /rooms/{id}` are manager-only. Both roles may `POST /guests`.
- `GET /availability` lists candidate rooms. `POST /quotes` calculates a price. Both are advisory.
- `POST /bookings` creates a hold. `GET /bookings?from=YYYY-MM-DD&to=YYYY-MM-DD` returns a bounded window plus totals for all active holds. `GET /bookings/{id}` returns the stay details.
- `POST /bookings/{id}/deposits` confirms a simulated stay. `balances` settles the rest. `check_in`, `check_out` and `cancel` are explicit transition endpoints. `GET /bookings/{id}/receipt` is non-fiscal.
- `GET /payments` shows the ledger. `POST /payments/{id}/refunds` and `GET /activity` are restricted to managers. `POST /webhooks/stripe` authenticates with a provider signature.

## Storage and migration order

1. Directory, property memberships, sessions, guests, units and nightly overrides.
2. Bookings, price snapshots, composite foreign keys and the GiST exclusion.
3. Payments, full refunds, provider event inbox, commands and audit entries.

`db/schema.rb` is the checked-in structure. The migration cycle confirmed that Rails 8.1 preserves the composite keys and exclusion in this format. Use `bin/rails db:migrate` for updates. A rollback may remove data and belongs only in a disposable test database.

## State and operational limits

```mermaid
stateDiagram-v2
    [*] --> Held
    Held --> Confirmed: deposit recorded
    Held --> Cancelled: release
    Held --> Expired: deadline
    Confirmed --> Cancelled: before arrival
    Confirmed --> InHouse: check-in timestamp
    InHouse --> Departed: settled and checked out
```

In-house and departed are display states derived from timestamps. The original confirmed interval remains reserved. A full refund is allowed after cancellation or an expired hold with a late payment. Prices exclude taxes. The app is scoped to small synthetic inventories. The guest and payment directories are not paginated and the audit UI displays the most recent 200 events. Server-side session and command retention need an operational policy before wider use.
