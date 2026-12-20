# MCP interface contract — target v1.0

This file distinguishes the v0.1 tools actually registered in the server from the planned production interface.

## v0.1 implemented tools

| Tool | Operation | Scope | Effects |
|---|---|---|---|
| `hka_connection_start` | Securely start user credential enrollment | `hka:connect` | Creates one-time enrollment record |
| `hka_connection_status` | Read connection metadata | `hka:read` | Read-only |
| `hka_connection_test` | Run HKA `Autenticacion` and validate JWT expiry | `hka:connect` | Network call; caches JWT in memory |
| `hka_disconnect` | Remove HKA connection and secret | `hka:connect` | Deletes stored connection |
| `hka_lookup_ruc_dv` | HKA `ConsultaRucDv` | `hka:read` | Read-only |
| `hka_get_document_status` | HKA `EstadoDocumento` | `hka:read` | Read-only |
| `hka_list_documents` | HKA `ListaDocumentos` | `hka:read` | Read-only |
| `hka_get_remaining_folios` | HKA `FoliosRestantes` | `hka:read` | Read-only |
| `hka_track_emails` | HKA `RastrearCorreos` | `hka:read` | Read-only |
| `hka_download_document` | HKA `Descarga` | `hka:read` | Returns HKA payload; artifact-store follow-up required |

## Planned tools for v0.2/v0.3

| Tool | HKA method | Required gate |
|---|---|---|
| `hka_prepare_invoice` | prepares payload for `Enviar` | Validate fiscal rules; do not issue |
| `hka_request_invoice_approval` | no direct HKA call | Create approval bound to exact payload hash |
| `hka_execute_approved_invoice` | `Enviar` | Validate one-use approval, `hka:issue`, idempotency and payload hash |
| `hka_prepare_annulment` | prepares `Anulacion` request | Check current status and business reason |
| `hka_execute_approved_annulment` | `Anulacion` | Explicit approver identity and `hka:annul` |
| `hka_send_document_email` | `EnvioCorreo` | `hka:email`; policy may require approval |
| `hka_reconcile_period` | `ListaDocumentos` + `EstadoDocumento` | Read scope; max seven calendar days per HKA list call |
| `hka_retrieve_document_artifact` | `Descarga` | Authenticated artifact endpoint; never return large Base64 to model |

## MCP resources

- `hka://capabilities` — current API capabilities and documented limits.
- `hka://catalogs/document-types` — versioned document type codes (future).
- `hka://catalogs/emission-types` — versioned emission type codes (future).
- `hka://catalogs/tax-types` — versioned tax codes (future).
- `hka://connections/{ruc}/{environment}/status` — masked connection metadata, scoped to the caller (future).
- `hka://documents/{cufe}/summary` — fiscal status and stored artifact references (future).

## MCP prompts

- `prepare_fiscal_invoice`: gather missing business fields, validate payload, and ask for approval before submission.
- `reconcile_fiscal_period`: list HKA documents, paginate, detect missing records, and summarize exceptions.
- `investigate_document`: inspect fiscal status, HKA codes, and email delivery history.
- `monitor_folios`: inspect available folios and recommend an operational action.

Prompts guide model behaviour; they do not replace server-side authorization or validation.
