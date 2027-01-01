# ADR 002 · Separate inventory from money

**Accepted for the local demo**

A browser may retry a deposit after losing the response. A cancelled hold may receive a payment event after the room has been sold again. Reusing one status or trusting a checkout redirect confuses payment state with availability.

## Decision

The controller runs one business command per membership and idempotency key. Its fingerprint includes the route, verb and canonical JSON body. A unique insert precedes the business write in the same transaction. A retry sees the committed response or succeeds after a rollback. Reusing a key for different content returns 409.

The simulator writes payments immediately. The optional sandbox first commits a pending record, then calls the provider outside database locks, using that record’s ID for outbound idempotency. A signed event goes into an inbox. Duplicate event IDs and different events about the same capture are handled independently. The booking lock is acquired before the payment lock. A late deposit becomes a reviewable payment. It never restores the previous allocation.

Full refunds have their own records and require a manager. The guest receipt displays only fresh server data, including after a refund. Delayed responses temporarily disable printing.

## Tradeoffs

A synchronous handler makes the transactional boundary visible in an interview. It is designed for low-volume demonstrations. A production version would need a persistent job runner for reconciliation, retention rules for command results, a review queue, verified operational limits and a decision on partial refunds and tax documents. Never enable live keys in this application.
