# Security policy for StayPilot

This repository is intended for source review and isolated demonstrations. Run it on loopback. Never expose the demo server or its sample accounts to the internet. Use only local, synthetic fixtures. Do not paste credentials or real records into issues, logs, screenshots or pull requests. Keep local settings and generated data out of Git.

## Trust boundary

The public surface is loopback HTTP in a synthetic demo. Anyone with access can deliberately choose a demo identity. Disabling demo mode removes that path. Browser writes require CSRF and a current server session. A membership scopes the data. The signed Stripe route is independent of customer cookies and disabled in simulator mode. A credentialed deployment, user provisioning, TLS, backups, invoice compliance and live payments are outside this demo.

## Reporting

Report concerns privately to the repository owner through an established private channel. If GitHub private vulnerability reporting is available, use it. Include the affected commit, expected and observed behavior, and a minimal synthetic regression case. Do not test anyone else’s service. If credentials are ever disclosed, notify their owner privately and arrange revocation before any cleanup.

Only the current development branch is maintained. Review security advisories and rerun negative cases before any release.
