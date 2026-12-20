# Autenticación — HKA-SDK / HKA

## 1) Gateway HKA-SDK (recomendado para tu app)

El gateway es **stateless multi-tenant**: no guarda credenciales. Las envías en **cada request**.

```http
X-HKA-Token-Empresa: <tu_token_empresa>
X-HKA-Token-Password: <tu_token_password>
```

- Se usan solo en endpoints que llaman a HKA (`/v1/documents/*` excepto build, `/v1/folios`, `/v1/ruc/query`, `/v1/email/track`).
- `/healthz`, `/v1/documents/build` y `/v1/catalog/*` no requieren credenciales.
- **Nunca** loguear, commitear ni exponer estos valores. Usar secret manager / env vars.

Ejemplo:
```bash
curl -s http://localhost:8080/v1/documents/send \
  -H 'Content-Type: application/json' \
  -H "X-HKA-Token-Empresa: $HKA_TOKEN_EMPRESA" \
  -H "X-HKA-Token-Password: $HKA_TOKEN_PASSWORD" \
  -d @factura.json
```

## 2) API REST HKA proveedor (upstream)

- Obtener JWT: `POST {BASE}/Autenticacion` con body JSON `{"usuario":"...","clave":"..."}`.
- Respuesta (ejemplo público): `{ "codigo":"200", "mensaje":"...", "token":"<JWT>", "expiracion":"..." }`.
- Usar el JWT en llamadas siguientes (header exacto **PENDIENTE CONFIRMAR** con Postman oficial HKA; patrón común `Authorization: Bearer <token>`).
- El HelpDesk indica también Token Empresa y Token Password como datos requeridos por el proveedor; confirmar su mapeo real (usuario/clave) con HKA.
- Tratar `expiracion` devuelta por la API como autoritativa; refrescar antes de expirar. No hardcodear vigencia.

Bases:
- Demo: `https://demointegracion.thefactoryhka.com.pa/api/`
- Prod: `https://integracion.thefactoryhka.com.pa/api/`

## 3) SOAP HKA proveedor (upstream)

- Credenciales por operación: `TokenEmpresa` y `TokenPassword` (campos del mensaje SOAP).
- Endpoint demo público observado: `https://demoemision.thefactoryhka.com.pa/ws/obj/v1.0/Service.svc`.
- Endpoint productivo: **confirmar con HKA** (no inferir).

## 4) PAC ↔ DGI

- Autenticación por **certificado digital de transmisión** y XML firmado (canal PAC-DGI). No aplica a integradores ERP.

## Buenas prácticas de secretos

- Cargar credenciales desde `HKA_TOKEN_EMPRESA` / `HKA_TOKEN_PASSWORD` (env/secret manager).
- Rotar ante fuga; separar demo/prod.
- En serverless, usar secrets nativos (AWS Secrets Manager, Vercel env, GCP Secret Manager).
- No incluir credenciales en prompts de IA, logs, tickets ni ejemplos compartidos.
