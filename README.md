# StayPilot

**In development** · Local demo verified · [Español](README.es.md)

[Watch the local demo · 53 s](docs/demo.mp4) · [English captions](docs/demo.en.vtt) · [Subtítulos en español](docs/demo.es.vtt)

StayPilot is a front desk for small hotels and campsites. The hard case is two people trying to reserve the same room while payments, cancellations and retries arrive out of order.

![A seven-night schedule for rooms, cabins and campsites](docs/images/calendar.png)

## Try it locally

With Docker Engine, Compose v2 or later and OpenSSL available, run this from the repository root.

```sh
bin/demo
```

Open [127.0.0.1:6211](http://127.0.0.1:6211). Use `DEMO_PORT=6412 bin/demo` if that port is taken. The app comes with two fictional properties, four selectable operators and a schedule relative to the first boot. Any visitor to this loopback demo can choose a demo identity. Keep it local.

1. Pick a free night and a guest. Inspect the quote and create a 15-minute hold.
2. Simulate a 30% deposit. Open a receipt and confirm the outstanding balance.
3. Cancel before arrival. The room becomes available. A manager can separately refund the captured payment.
4. Switch account from the sidebar. Front desk staff cannot issue refunds, and the other property has a separate calendar.
5. Use **ES** to switch languages. Open search with Ctrl+K or Cmd+K.

[Quote](docs/images/quote.png) · [Hold](docs/images/hold.png) · [Receipt](docs/images/receipt.png) · [Mobile](docs/images/mobile.png) · [Demo walkthrough](docs/demo.md)

`bin/demo status` checks the containers. `bin/demo expire` expires old holds and sessions. `bin/demo stop` stops the local stack and preserves the database volume. Keep the generated, ignored `.local/demo.env` alongside that volume. Do not commit it.

## Engineering walkthrough

![One room, two requests](docs/decision.en.svg)

Try to reserve the same unit in two sessions. The availability query is advisory. PostgreSQL enforces the half-open date range in the transaction that writes the booking. The losing request receives a conflict and can refresh its calendar.

[Reproduce the checks](docs/evidence.md) · [Study guide](docs/study.md) · [AI assistance](docs/AI-ASSISTANCE.md)

## Architecture

```mermaid
flowchart LR
  R[React 19 and TypeScript] -->|same-origin REST| A[Rails 8.1]
  A -->|membership and policy| B[Booking transaction]
  B -->|range exclusion| P[(PostgreSQL 18)]
  A -->|local by default| M[Simulator]
  A -. optional test key .-> S[Stripe sandbox]
  S -. signed event .-> W[Event inbox]
  W --> P
  P -->|ledger snapshot| A
```

- **Concurrency.** The database excludes overlapping active date ranges per property and unit. Departure is exclusive. The losing transaction produces HTTP 409. [Decision](docs/adr/001-booking-invariants.md)
- **Money.** Nightly prices are frozen as integer USD cents. Commands and the financial changes they cause commit together. A duplicate command returns the first result. Provider event IDs and payment IDs address different duplication cases. [Decision](docs/adr/002-payments.md)
- **Access.** A revocable Rails login and CSRF token protect browser writes. The server selects the property from a membership. Composite foreign keys also prevent inconsistent guest, room and ledger references.
- **Experience.** The calendar, directories, ledger and audit view use React, TypeScript, Vite and TanStack Query. The server serves the built browser client in the container. There is no public database port.
- **Cloud.** A separate Linux origin for Rails and PostgreSQL is intentional. A Cloudflare entry point would be evaluated only if a hosted demo is approved. There is currently no public service.

## Development

Use Ruby 3.4.13, PostgreSQL 18 with permission to create the `btree_gist` extension, and Node 24 LTS. Use isolated local databases. Configure standard `PGHOST`, `PGPORT`, `PGUSER` and `PGPASSWORD` variables for your local instance if necessary. The role needs permission to create the development and disposable test databases. Do not point the demo at a shared database. The application reads the shell environment, not an automatically loaded dotenv file.

```sh
(cd api && bundle install && bin/rails db:prepare && bin/rails db:seed)
(cd web && npm ci --ignore-scripts && npx playwright install chromium)
bin/check
```

Use two terminals for development.

```sh
(cd api && bundle exec puma -C config/puma.rb)
(cd web && npm run dev)
```

Playwright can use an existing Chrome binary via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`. Browser tests compile the app and serve it on 6411 against `staypilot_browser_test`. This database is cleared on each test run. Rails tests use `staypilot_test`. Development uses `staypilot_development`.

## Review the work

[REST contract](contract/openapi.yaml) · [Schema and routes](docs/system.md) · [Local verification](docs/evidence.md) · [Study guide](docs/study.md) · [AI assistance](docs/AI-ASSISTANCE.md) · [Safety](SECURITY.md)

**Boundaries.** All amounts and identities are synthetic. The included Compose stack forces simulation. The optional [test-mode adapter](docs/sandbox.md) was exercised using SDK-generated signatures and stubbed responses. A real Stripe account was not connected. Receipts have no tax validity. No production hardening, load certification, public release, paid service or hosted uptime is claimed. Local cloud bill for these checks was USD 0, excluding hardware and electricity.

The [MIT license](LICENSE) covers original code. Dependencies and locally bundled fonts retain their own licenses. Manrope and Newsreader use the SIL Open Font License. Lucide icons are provided by the lucide-react package.
