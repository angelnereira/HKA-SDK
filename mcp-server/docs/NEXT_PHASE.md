# Implementation roadmap

## v0.2 — Contract completion
- Import official HKA Postman collection and fixtures.
- Confirm headers, verbs, body schemas and response/error codes for every REST method.
- Add contract tests for authentication, issue, status, annul, download, list, folios, email and RUC/DV.
- Add encrypted artifact store for XML/PDF.

## v0.3 — Human approval and fiscal writes
- `hka_prepare_invoice`: accept a prepared document or fetch it from the host business system.
- `hka_approve_operation`: portal approval signed for tenant/user, exact payload hash and expiry.
- `hka_execute_approved_operation`: execute `Enviar` once with idempotency guard and persist request/response.
- Same pattern for `Anulacion` and `EnvioCorreo`.
- Reconcile ambiguous timeouts with `EstadoDocumento` and `ListaDocumentos` before retrying.

## v0.4 — Orchestration and automation
- Period reconciliation workflow.
- Scheduled folio monitoring and alerts.
- Post-emission status polling and artifact retrieval.
- Email delivery tracking.
- Queue/outbox, dead-letter handling, bounded retries and OpenTelemetry.

## v1.0 — Production readiness
- Full security review and penetration test.
- Tenant isolation verification.
- DR/backup/recovery test.
- HKA demo homologation, production credentials and operational runbooks.
- Signed versioned catalog/schema package.
