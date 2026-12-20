# Production security checklist

- [ ] Enforce HTTPS only; terminate TLS at Caddy or an approved reverse proxy.
- [ ] OIDC provider issues access tokens specifically for this MCP resource; verify issuer, signature, audience, expiry and scopes.
- [ ] Configure `TENANT_CLAIM` for the actual IdP claim (`tenant_id`, `tid`, or equivalent).
- [ ] Portal enrollment requires an authenticated user session in addition to one-time token.
- [ ] Add origin/CSRF protections and rate limits to enrollment endpoints.
- [ ] Use Azure Key Vault or HashiCorp Vault; do not use local file store in production.
- [ ] Give the runtime identity only get/set/delete permissions on the dedicated HKA secret namespace.
- [ ] Do not log authorization headers, cookies, enrollment tokens, JWTs, company tokens, passwords, or request bodies containing credentials.
- [ ] Ensure reverse proxy/access logs do not capture URL fragments or credential form bodies.
- [ ] Bind each connection to one tenant, RUC and environment; never accept tenant IDs from model tool arguments.
- [ ] Add negative tests proving Tenant A cannot read Tenant B connection, RUC, documents or artifacts.
- [ ] Add human approval for invoice issue, annulment and external email actions; approval must bind payload hash, operation, tenant, subject and expiry.
- [ ] Add idempotency protection and state reconciliation for ambiguous timeouts before retrying invoice issue.
- [ ] Add encrypted artifact storage and retention/deletion controls for XML/PDF.
- [ ] Add audit events, correlation IDs, OpenTelemetry traces and metrics with PII/secret redaction.
- [ ] Back up PostgreSQL and artifact storage; test restore and secret-vault recovery.
- [ ] Rotate the local master key only with a tested re-encryption process; prefer managed identity in production.
- [ ] Validate the exact HKA Postman collection and run demo contract tests before enabling production calls.
