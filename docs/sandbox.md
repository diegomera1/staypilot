# Test payments only

Keep `BILLING_MODE=simulator` for the normal demonstration. No secret is required. The Compose definition is fixed to that mode.

The adapter targets [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) and [test refunds](https://docs.stripe.com/api/refunds/create). The live environment is not supported. The following verification is only for a separately authorized, isolated development sandbox.

1. Use a private secret manager and a disposable local database. Keep the virtual property and its tests separate from customer data. Never use the public demo-login switch on a network-accessible host.
2. Prepare synthetic fixtures in simulator mode first. Switch the native development process to `BILLING_MODE=stripe_test` only with a test secret, the matching signing secret, and the correct `APP_ORIGIN`. The configuration rejects non-test API keys. Do not use simulated payments created previously to test refunds.
3. After explicit authorization, forward only the subscribed test events to the Rails development receiver. The needed events are `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `refund.created`, `refund.updated` and `refund.failed`.
4. Start a new hold. Use only the [provider’s test values](https://docs.stripe.com/testing). Verify a single capture in the ledger and an immutable quote. Resend a delivery and check the count. Cancel and request a full refund. Verify the final state independently in the sandbox.

The signing secret is used with the original request body. A checkout redirect never grants a room. Failed or mismatched events do not confirm stays. The local 15-minute deadline may precede the end of an external Checkout session. Late money requires review.

**Verification boundary**. The automated suite exercises the real Stripe SDK signature verifier locally and stubs outbound network calls. No sandbox session or provider-side refund was executed. [Stripe webhook guidance](https://docs.stripe.com/webhooks)
