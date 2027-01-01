# Reproduced checks

Local development verification on 31 December 2026 in Ecuador. The code under test, including the delayed-receipt fix, is in commit `a2b8133`. User-facing app dates are generated relative to the first database seed.

| Check | Environment | Observed result |
| --- | --- | --- |
| Rails | Ruby 3.4.13, Rails 8.1.4.1, PostgreSQL 18.7 on macOS arm64 | 23 tests, 264 assertions, zero failures or skips |
| Migrations | Three migrations on an empty local database | Apply, rollback all three, reapply and load the schema. Same schema before and after. |
| Reseed | Two runs on the same local database | 2 properties, 20 units, 44 guests, 25 bookings and 27 payments after both runs |
| HTTP concurrency | Independent operator sessions, same room and dates | One 201, one 409 and one stored stay. This is a correctness check, not a throughput benchmark. |
| Client | Node 24.22.3, TypeScript 6.0.3, Vitest | Type checking and build succeeded. Three unit tests passed. |
| Playwright | Chrome on macOS, desktop and 390 × 844 mobile viewport | Six tests passed, including a race, a full refund, account isolation, a Spanish flow and schema checks on all 23 operations. The webhook endpoint returns 404 in simulator mode. |
| Accessibility | axe WCAG 2.0/2.1 A and AA rules on the tested calendar and dialog states | No violations after fixing accessible names. Keyboard search and Escape tested. No full assistive-technology audit. |
| Payment safety | Stripe Ruby SDK with locally signed synthetic fixtures and stubbed transport | Invalid signatures, duplicate events, late payments, amount and currency mismatch, stale messages, provider errors and refund ordering covered. No network payment. |
| Static checks | RuboCop, Biome and Brakeman | Passed. Brakeman reported zero errors and zero warnings. |
| Known advisory lookup | Public package names and exact versions from both lockfiles | At the check, OSV returned no matches for 85 RubyGems and 110 npm name/version pairs. npm audit reported zero findings. This does not cover OS packages or unknown vulnerabilities. |
| Docker | Local isolated Linux ARM64 VM, Compose 5.8.1 | Both containers became healthy. The browser accessed the built app, loaded four demo logins and completed the recorded scenario. PostgreSQL had no published port. |

## How to repeat

Run `bin/check` as described in the [README](../README.md). It tests the database and local HTTP behavior, not the Docker daemon. Run `bin/demo` separately to reproduce the container path. Public CI has not been run. No hosting performance is claimed.

The [OpenAPI document](../contract/openapi.yaml) is parsed and validated during the browser suite. Successful responses are compared to the documented schemas, along with selected negative responses. This is not exhaustive fuzzing.

## Regression worth reviewing

The first demo recording observed that reopening the same receipt immediately after a refund could display the previous cached balance until a request finished. The server ledger already showed the refund. The UI now renders a loading state, removes the inactive receipt from the query cache and disables printing during a refresh. The Playwright test pauses that response and checks both the interim screen and the final zero balance.
