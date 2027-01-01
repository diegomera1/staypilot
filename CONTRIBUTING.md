# Contributing to StayPilot

Start with the English or Spanish README and the architecture decision records. Open a focused branch. Describe the failing case first, then implement the smallest change that fixes it. Include a negative test and a short note on the tradeoff. Keep user-facing changes keyboard accessible, verify a narrow viewport, and use fictional fixtures.

## Local gates

Run `bin/check` with dedicated local PostgreSQL databases. Test the container separately with `bin/demo` and `bin/demo stop`. Check the HTTP race and delayed receipt cases in `web/e2e/desk.spec.ts` whenever adjusting transactions or caching.

Keep lockfiles in sync. Use a separate database or local state for tests. Never run cleanup scripts against shared resources. Document any AI assistance, the code you inspected yourself, the checks you ran, and what remains unverified. Commit messages should describe an actual change. Do not publish packages, data or deployments from CI.
