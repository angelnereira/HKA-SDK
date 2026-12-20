# TFHKA MCP Server — starter v0.1.0

Servidor MCP remoto para The Factory HKA Panamá. El paquete contiene una base ejecutable en TypeScript, transporte Streamable HTTP, validación de tokens OIDC, conexión segura de credenciales HKA por portal web, persistencia de metadatos en PostgreSQL y almacenamiento cifrado de secretos.

> **Estado:** starter funcional para ciclo de conexión y herramientas de consulta. No es una certificación de conformidad HKA ni una integración productiva completa. La documentación pública de HKA no fija inequívocamente todos los encabezados de autenticación ni todos los contratos ejecutables. El adaptador falla de forma cerrada hasta configurar los encabezados confirmados por la colección Postman oficial.

## Incluido

- MCP remoto sobre Streamable HTTP (`POST /mcp`).
- OIDC/OAuth 2.1 Resource Server: issuer, firma JWT, expiración, audiencia y scopes.
- Descubrimiento de Protected Resource Metadata.
- Aislamiento por `tenant_id` (claim configurable) y RUC.
- Herramienta `hka_connection_start`: crea un enlace temporal de vinculación, sin capturar secretos en el modelo.
- Portal de credenciales HKA: recibe Token Empresa, Token Password, usuario API y clave API por HTTPS.
- Almacenamiento local AES-256-GCM para laboratorio y Azure Key Vault para despliegue productivo.
- PostgreSQL para conexiones, vencimiento de enrolamientos y auditoría.
- Caché de JWT en memoria con expiración; nunca se devuelve al modelo.
- Herramientas read-oriented para RUC/DV, estado documental, listado, folios, rastreo de correo y descarga.
- Regla de ventana máxima de siete días para `ListaDocumentos` y tratamiento explícito del código 203.
- Docker Compose, PostgreSQL y Caddy para TLS.

## No incluido todavía

Las operaciones que producen efectos fiscales o comunicaciones externas (`Enviar`, `Anulacion`, `EnvioCorreo`) no se exponen como herramientas directas en v0.1. Deben añadirse en una versión siguiente con una puerta de aprobación humana en el servidor: payload inmutable, hash, identidad aprobadora, vencimiento y token de ejecución de un solo uso. No es suficiente aceptar `confirm=true` enviado por el modelo.

La descarga XML/PDF devuelve el contrato recibido de HKA, que puede incluir Base64. Para producción, se recomienda cambiarla a un Artifact Store cifrado que devuelva un identificador/enlace de descarga controlado y no exponga el Base64 completo al contexto del modelo.

## Requisitos

- Node.js 22 o superior.
- PostgreSQL 17 (incluido en Docker Compose).
- Un proveedor OIDC/OAuth compatible con los requisitos MCP (por ejemplo, Microsoft Entra ID o Keycloak).
- Un nombre DNS y TLS HTTPS para despliegue remoto.
- Credenciales oficiales de HKA para el ambiente demo y, cuando corresponda, producción.
- La colección Postman oficial vigente de HKA para confirmar los encabezados exactos, el transporte de Token Empresa/Token Password, los verbos y los cuerpos de cada método.

## Instalación local

```bash
cp .env.example .env
# Editar .env: completar URL, OIDC, DATABASE_URL y clave maestra local.
openssl rand -base64 32
npm install
npm run build
npm start
```

Para desarrollo con recarga:

```bash
npm run dev
```

El proceso crea el esquema PostgreSQL al iniciar. Para ejecución local se necesita que PostgreSQL esté disponible y que `DATABASE_URL` apunte a él.

## Despliegue Docker Compose

```bash
cp .env.example .env
cp .env.compose.example .env.compose
```

Combina los valores de `.env.compose.example` en `.env`, completa el resto de `.env`, configura DNS para `MCP_DOMAIN`, y ejecuta:

```bash
docker compose up -d --build
```

Caddy escucha en 80/443 y obtiene TLS automáticamente si el DNS y el acceso público al dominio permiten la validación ACME. Para una red interna, instala un certificado de la CA corporativa y ajusta Caddyfile.

## Configuración de OIDC

El proveedor debe emitir access tokens para esta API, con:

- `iss` igual a `OIDC_ISSUER`.
- `aud` igual a `OIDC_AUDIENCE`.
- `sub` identificando al usuario.
- claim de tenant (por defecto `tenant_id`, configurable como `tid` para Microsoft Entra ID).
- `scp` o `scope` con `hka:access` y scopes de operación.
- claim de roles opcional (por defecto `roles`).

Scopes de aplicación recomendados:

- `hka:access`: permiso para conectarse al MCP.
- `hka:read`: consultar documentos, estados, folios, RUC/DV, trazabilidad y descargar artefactos.
- `hka:connect`: vincular, probar y desconectar conexiones PAC.
- `hka:issue`: solicitar emisión de documentos.
- `hka:annul`: solicitar anulaciones.
- `hka:email`: enviar documentos por correo.
- `hka:admin`: administración de tenant, credenciales, permisos y políticas.

El servidor valida globalmente `hka:access` y cada herramienta aplica un permiso adicional.

## Almacenamiento de credenciales

### Laboratorio / nodo único

`SECRET_STORE_MODE=file` usa AES-256-GCM, una clave maestra de 32 bytes desde `LOCAL_MASTER_KEY_BASE64` y volumen persistente protegido. No guardes `.env` en Git ni montes el volumen en otros servicios.

### Producción

Usa `SECRET_STORE_MODE=azure-key-vault`, una Managed Identity o service principal con permisos mínimos para secretos, y configura `AZURE_KEY_VAULT_URL`. El valor `secret_ref` en PostgreSQL es una referencia; no contiene las credenciales.

## Flujo de alta de credenciales

1. El modelo invoca `hka_connection_start` con RUC y ambiente.
2. El servidor genera un secreto aleatorio de 256 bits, guarda solo su hash en PostgreSQL, con expiración y asociación al tenant/usuario/RUC/ambiente.
3. La herramienta devuelve un enlace con el token en el fragmento URL (`#token=...`). El fragmento no se transmite al servidor en la petición HTTP inicial; el JavaScript lo extrae, limpia la barra de dirección y lo envía en `X-HKA-Enrollment`.
4. El usuario escribe credenciales en el portal HTTPS. El portal no las envía a MCP ni al modelo.
5. El servidor consume el token de un solo uso y llama a `Autenticacion` con `usuario` y `clave`.
6. Si HKA responde con `codigo=200` y un JWT con expiración válida, el servidor guarda las credenciales en el Vault y registra metadatos en PostgreSQL.
7. El modelo puede llamar `hka_connection_status` o `hka_connection_test`. Nunca recibe JWT ni secretos.

El enlace de enrolamiento es una credencial temporal de tipo bearer. En producción debe usarse HTTPS, expiración corta, un solo uso, protección de logs, rate limiting, sesión de usuario en el portal y controles de origen/referrer. No envíes las credenciales de HKA en prompts, argumentos MCP, variables del cliente LLM o conversaciones.

## Configuración de cabeceras HKA pendiente

Los nombres exactos de los headers que transportan JWT, Token Empresa y Token Password no se fijan por defecto. Completa en `.env` después de verificarlos en la colección Postman que corresponda a tu cuenta y al ambiente:

- `HKA_JWT_HEADER_NAME`
- `HKA_JWT_HEADER_PREFIX` (por ejemplo, el prefijo definido oficialmente; no asumir `Bearer `)
- `HKA_COMPANY_TOKEN_HEADER_NAME`
- `HKA_COMPANY_PASSWORD_HEADER_NAME`

Si algún valor queda vacío, los métodos protegidos no continúan. Si el proveedor establece que alguno de esos datos viaja en el body y no en headers, adapta `HkaClient.buildHeaders()` y los esquemas de cada método al contrato ejecutable confirmado; no fuerces su envío en headers.

## Herramientas disponibles en v0.1

| Herramienta | Scope | Método HKA |
|---|---|---|
| `hka_connection_start` | `hka:connect` | portal de vinculación + `Autenticacion` al completar |
| `hka_connection_status` | `hka:read` | metadatos internos |
| `hka_connection_test` | `hka:connect` | `Autenticacion` |
| `hka_disconnect` | `hka:connect` | almacén interno |
| `hka_lookup_ruc_dv` | `hka:read` | `ConsultaRucDv` |
| `hka_get_document_status` | `hka:read` | `EstadoDocumento` |
| `hka_list_documents` | `hka:read` | `ListaDocumentos` |
| `hka_get_remaining_folios` | `hka:read` | `FoliosRestantes` |
| `hka_track_emails` | `hka:read` | `RastrearCorreos` |
| `hka_download_document` | `hka:read` | `Descarga` |

## Verificación del servidor

- `GET /healthz` — health check.
- `POST /mcp` — endpoint MCP Streamable HTTP protegido.
- `/.well-known/oauth-protected-resource/mcp` — Protected Resource Metadata.
- `/connect/hka` — formulario seguro de alta de credenciales.
- `/v1/hka/enrollments/complete` — endpoint de finalización de alta, protegido por token de un solo uso.

Prueba la conexión con MCP Inspector o cualquier cliente MCP remoto compatible; usa el flujo OAuth/OIDC del proveedor configurado.

## Pendientes obligatorios antes de producción

1. Obtener y fijar la colección Postman HKA que corresponde a la cuenta y al ambiente; registrar versión/hash.
2. Confirmar mapping entre Token Empresa/Token Password y usuario/clave del JWT, además de headers, prefijos, verbos y Content-Type.
3. Obtener ejemplos reales de éxito/error para los diez métodos REST y convertirlos en pruebas contractuales.
4. Añadir aprobación humana de emisión, anulación y envío de correo.
5. Añadir Artifact Store con descarga firmada o autenticada para XML/PDF.
6. Añadir rate limiting, WAF/API gateway, observabilidad OpenTelemetry y alertas.
7. Añadir política de retención, backup cifrado y procedimiento de rotación/revocación de secretos.
8. Validar multi-tenant con pruebas negativas de acceso cruzado.
9. Ejecutar homologación en demo antes de habilitar producción.

## Fuentes oficiales de referencia

- HKA REST methods: https://helpdesk.thefactoryhka.com.pa/hc/es-419/articles/34715676831252-M%C3%A9todos-del-Web-Service-API-REST
- HKA JWT Authentication: https://helpdesk.thefactoryhka.com.pa/hc/es-419/articles/34728586532244-M%C3%A9todo-Autenticaci%C3%B3n-Json-web-token
- MCP Authorization Specification: https://modelcontextprotocol.org/specification/2026-07-28/basic/authorization
- MCP TypeScript SDK v2: https://ts.sdk.modelcontextprotocol.io/v2/
- MCP TypeScript SDK authorization: https://ts.sdk.modelcontextprotocol.io/v2/serving/authorization.html
