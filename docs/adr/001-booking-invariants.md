# ADR 001 · A booking is a half-open date range

**Accepted for the local demo**

Two front desk operators can both read “available” before either transaction writes. A check followed by an insert admits a race. Serializing the entire calendar would also delay unrelated reservations.

## Decision

Use PostgreSQL dates, one property time zone, one unit and `[check_in, check_out)`. Install `btree_gist`. The `no_overlap` exclusion combines equality on property and room IDs with range overlap. The predicate includes `held` and `confirmed`. Compare-and-insert stays in one transaction. The shared room lock keeps edits to capacity or rates out of the quote/write interval. It permits competing readers and the exclusion decides occupancy.

A hold has a UTC deadline. Reading availability treats elapsed holds as inactive. Before inserting, the service expires any elapsed holds for the room under row locks. A separate maintenance command releases stale rows in bulk. This avoids mixing a moving clock with index membership. Cancelling before arrival changes the status and immediately frees the range.

## Consequences

SQLite-only tests would miss the guarantee. We run PostgreSQL in development, CI and the demo. A matching constraint failure maps to 409 after rollback. Other database failures are never reported as “sold out.” Database-backed tests cover adjacency, overlap, date limits, price snapshots, other properties and simultaneous writes.

The model intentionally does not support shared beds, room changes within a stay or selling a unit for the rest of an early departure. Those need explicit inventory semantics first.

[PostgreSQL range constraints](https://www.postgresql.org/docs/current/rangetypes.html#RANGETYPES-CONSTRAINT) · [Active Record and PostgreSQL](https://guides.rubyonrails.org/active_record_postgresql.html#exclusion-constraints)
