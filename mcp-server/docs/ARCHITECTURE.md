# Architecture decision record — TFHKA MCP Server v0.1

## Decisions

- Remote-first MCP via Streamable HTTP; local stdio can be a separate deployment profile later.
- Official MCP TypeScript SDK v2, Node.js, Express.
- OIDC provider is external; the MCP service acts as OAuth resource server and validates issuer, signature, expiry and audience.
- Tenant identity is derived only from a validated token claim. The model never supplies `tenant_id`.
- HKA connections are isolated by `(tenant_id, RUC, environment)`.
- PostgreSQL stores metadata and audit records only.
- HKA secrets are stored through a SecretStore abstraction: AES-256-GCM local store for development or Azure Key Vault for production.
- HKA JWTs are cached in process memory until shortly before expiry and are never emitted as tool results.
- HKA credentials are captured by a separate HTTPS portal, not MCP Elicitation or tool arguments.
- High-impact fiscal writes require a server-side approval ceremony in a later release.

## Trust boundaries

1. MCP host/model: untrusted caller of tools; no HKA raw credentials.
2. MCP HTTP edge: validates OAuth access token before tools execute.
3. Tenant/authorization layer: derives subject, tenant and scopes from signed claims.
4. Secret store: only the backend can read/write HKA credential values.
5. HKA adapter: sole component allowed to call HKA REST endpoints.
6. HKA PAC: external provider; requests/responses must be contract-tested and retained under policy.

## Credential flow

`hka_connection_start` creates a cryptographically random enrollment token. Only a SHA-256 hash is stored. The token has a short TTL and is consumed once. The browser transmits it in a custom header after reading it from a URL fragment. Credentials are submitted directly to the backend over HTTPS. The backend validates the JWT-generation method, writes the secrets to the vault and stores a non-secret reference in PostgreSQL.

The user and tenant binding originates from a verified MCP access token and is persisted in the enrollment row. The browser must not be able to choose a tenant, user, vault key, environment or arbitrary HKA base URL.

## Security controls required for production

- TLS from client to edge and service-to-service TLS where applicable.
- Strict OAuth issuer/audience/scope validation and short-lived access tokens.
- Rate limiting on enrollment and credential-validation routes.
- Authenticated portal session in addition to the single-use enrollment token.
- CSRF/origin controls; no permissive CORS.
- Secret values and Authorization headers excluded from application, reverse proxy, APM and exception logs.
- Secrets never in model-visible tool inputs/outputs, prompts, resources, or conversation memory.
- RUC and tenant authorization enforced on every database lookup.
- Use managed identity / workload identity to access Azure Key Vault.
- Single-use approvals bound to payload hash, tenant, user, operation and expiry for fiscal writes.
- Immutable audit trail for connection, validation, lookup, document actions and approvals.
- Backups of PostgreSQL and artifacts; vault backup/recovery tested separately.

## Known contract gap

The published HKA article lists Token Empresa, Token Password and JWT as required credentials. The JWT generation article shows `usuario` and `clave` in the body. Public materials do not fully establish the transport/header names for the three credential items or prove whether login credentials map to the two company tokens. The implementation keeps those values separate and requires exact header configuration from the official collection. This is a deliberate fail-closed behaviour.
