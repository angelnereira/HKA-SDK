# Smoke test (Gateway)

## Sin credenciales (local)
```bash
go run ./cmd/hka-gateway &
./scripts/smoke-gateway.sh http://localhost:8080
```
Valida: `/healthz`, `/v1/documents/build` (cálculo/validación) y catálogo.

## Con credenciales HKA (humano)
1. Exportar secrets en entorno (no pegarlos en chat/logs):
   - `HKA_TOKEN_EMPRESA`
   - `HKA_TOKEN_PASSWORD`
   - `HKA_ENDPOINT` (SOAP, ej. `https://emision.thefactoryhka.com.pa/ws/obj/v1.0/Service.svc`)
   - `HKA_REST_BASE` (REST, ej. `https://integracion.thefactoryhka.com.pa/api`)
2. Importar en Postman `docs/api/hka-gateway.postman_collection.json` + `docs/api/hka-gateway.postman_environment.json`.
3. Ejecutar en orden: health → build → send → status → list → xml/pdf → email/track → folios → ruc.
4. Guardar evidencia anonimizada (sin tokens). Ante timeout en `send`, consultar `status` antes de reenviar.

Notas verificadas:
- `ListaDocumentos` es REST-only (requiere `HKA_REST_BASE`).
- Rate limit real: HTTP 429 / código 203 → esperar 30s y reintentar.
- `codigo=102` en lista = sin documentos (resultado vacío normal).

## Automatizable
- `make test` — unit tests SDK.
- `make smoke` — smoke sin credenciales (gateway corriendo).
- `make lint-openapi` — lint OpenAPI (requiere npx).