# UX / Workflows / Orquestación (para productos que consumen el SDK)

> **Este repo es un SDK/gateway, no una UI.** Este documento traduce el diseño funcional (PDF UX/workflows, v1.0) a contratos y flujos que una interfaz de usuario o backend de producto puede implementar **sobre** HKA-SDK.

## Principio

El usuario final opera conceptos de negocio (**Factura, Nota, Cliente, Estado fiscal, Correo, Folios**), no métodos SOAP/REST de HKA. La UI consume operaciones de producto; el SDK/gateway resuelve la integración HKA.

```text
UI / App / POS / ERP
        │  (operaciones de negocio)
        ▼
Backend de producto (orquestación, estado, auditoría, idempotencia)
        │  (SDK Go directo o HTTP al Gateway)
        ▼
HKA-SDK Gateway / Go SDK
        │
        ▼
The Factory HKA (PAC) → DGI
```

## Operaciones de producto recomendadas (capa del producto)

| Operación producto | Llamadas SDK/Gateway | Notas |
|---|---|---|
| `validateInvoiceDraft` | `POST /v1/documents/build` | Dry-run; calcula totales; no emite. |
| `issueInvoice` | build (opcional) → `POST /v1/documents/send` → persistir respuesta → `POST /v1/documents/status` | No marcar autorizada sin confirmación de estado. |
| `getFiscalStatus` | `POST /v1/documents/status` | Reconciliar ante timeout/ambigüedad. |
| `listDocuments` | `POST /v1/documents/list` (gateway) o upstream HKA | Ventana <=7 días, paginación. Reconciliar contra índice local. |
| `downloadEvidence` | `POST /v1/documents/xml` + `POST /v1/documents/pdf` | Guardar bytes + hash + CUFE. |
| `sendInvoiceEmail` | `POST /v1/documents/email` | Solo si política lo permite; separar estado entrega. |
| `trackInvoiceEmail` | `POST /v1/email/track` | No inferir lectura/entrega sin evidencia del proveedor. |
| `annulDocument` | `POST /v1/documents/cancel` → `POST /v1/documents/status` | Confirmación reforzada; no es "eliminar". |
| `createCreditNote` / `createDebitNote` | `POST /v1/documents/send` (tipo 04/05/06/07) + status + descarga | Nueva emisión vinculada; no sustituye anulación. |
| `lookupRuc` | `POST /v1/ruc/query` | Prellenar/validar receptor; cache con TTL. |
| `checkFolios` | `GET /v1/folios` | Alertar por umbral; no asumir reserva de folio. |
| `reconcilePending` | status (+ lista upstream ventana 7 días) | Nunca reenviar `send` a ciegas tras timeout. |

## Modelo de estados (separar 3 dimensiones)

> Los estados internos son recomendados; mapear a valores reales HKA/DGI con evidencia.

### A) Estado técnico (sistema)
`Draft` → `Validating` → `Ready` → `Queued` → `Submitted` → `Unknown` | `TechnicalError`

### B) Estado fiscal (HKA/DGI)
`NotSubmitted` | `Pending` | `Authorized` | `Rejected` | `AnnulmentPending` | `Annulled` | `Unmapped`

### C) Estado de entrega (correo)
`NotRequested` | `Requested` | `TrackingPending` | `ProviderReported` | `Error` | `Unknown`

**Regla:** una factura puede estar `Authorized` y `Email Error` al mismo tiempo. No mezclar dimensiones.

## Workflows (secuencias API)

### WF-01 Emisión asistida (POS/venta)
1. Captura venta/cliente/items (UI).
2. `POST /v1/documents/build` → mostrar errores por campo / resumen fiscal.
3. Confirmación usuario.
4. Persistir borrador + idempotency key interna (origen=venta). Si ya existe emisión para la venta, abrirla (no duplicar).
5. `POST /v1/documents/send`.
6. Guardar respuesta (CUFE, protocolo, QR, mensaje, raw).
7. `POST /v1/documents/status` → mapear estado fiscal.
8. Si `Authorized`: `POST /v1/documents/xml` + `/pdf` → almacenar.
9. Si política habilitada: `POST /v1/documents/email`.
10. `POST /v1/email/track` (polling controlado).

### WF-02 Timeout / respuesta ambigua (anti-duplicidad)
1. `send` devuelve timeout/502/ambigüedad.
2. Marcar técnico=`Unknown` (no `Authorized`).
3. Consultar `POST /v1/documents/status` por clave fiscal.
4. Si no localizado, reconciliar con lista/soporte (ventana 7 días en HKA) antes de reenviar.
5. Solo reenviar cuando haya certeza de no emisión válida y secuencia autorizada.

### WF-03 Consulta y evidencia
`/v1/documents/status` → si autorizado → `/v1/documents/xml` y/o `/v1/documents/pdf` (cache local por CUFE).

### WF-04 Entrega por correo
`/v1/documents/email` (documento autorizado/disponible según política) → registrar intento → `/v1/email/track` → mostrar estado proveedor (sin inventar "leído").

### WF-05 Anulación controlada
1. Verificar elegibilidad (ventana/reglas) + motivo + permiso.
2. Confirmación reforzada UI.
3. `POST /v1/documents/cancel`.
4. `POST /v1/documents/status` para confirmar resultado.
5. Registrar auditoría (quién/cuándo/motivo/respuesta).

### WF-06 Nota de crédito/débito referenciada
1. Seleccionar documento origen autorizado.
2. Construir nota (tipo 04/05) con referencia/CUFE.
3. `build` → confirmación → `send` → `status` → `descarga`.
4. Vincular nota↔origen en dominio local.

### WF-07 Consulta RUC antes de emitir
`POST /v1/ruc/query` → mostrar razón social/DV/afiliación FE → usuario confirma → prellenar cliente.

### WF-08 Monitor de folios
`GET /v1/folios` periódico (ej. 1-4h) → alertas por umbral → bloquear campañas masivas si no hay capacidad (política producto).

### WF-09 Conciliación histórica
Listar por ventanas de <=7 días (upstream) + comparar con índice local → consultar estado/detalle faltantes → descargar evidencias faltantes.

### WF-10 Centro de incidencias
Cola de casos `TechnicalError/Unknown/Rejected/EmailError` con acción recomendada, reintento seguro, y bitácora.

## Matriz UI (resumen)

| Pantalla | Datos mínimos | API/SDK |
|---|---|---|
| Dashboard fiscal | autorizadas, rechazadas, pendientes, folios, errores | status/index local + `/v1/folios` |
| Emisión | cliente, items, totales, validación | `/v1/documents/build`, `/send` |
| Documentos | CUFE, número, fecha, estado, receptor, total | índice local + status/lista upstream |
| Detalle fiscal | respuesta HKA, XML/PDF, correo, auditoría | `/status`, `/xml`, `/pdf`, `/email/track` |
| Correos | destinatario, intentos, estado proveedor | `/email/track` |
| Operaciones | anular, nota crédito/débito | `/cancel`, `/send` |
| Incidencias | casos pendientes/ambiguos | reconciliación local + status |

## Reglas UX críticas

- **No** mostrar "autorizada" hasta confirmar estado fiscal.
- **No** reenviar `Enviar` a ciegas ante timeout: primero `status`/reconciliación.
- **No** confundir correo con autorización fiscal.
- **Anulación ≠ eliminación**; nota crédito/débito ≠ anulación.
- Validar antes de transmitir (`build`).
- Idempotencia por documento/origen en la capa de producto.
- Guardar request/response/raw, CUFE, protocolo, hashes de artefactos.
- Manejar ventana 7 días y paginación de `ListaDocumentos` (upstream).

## Qué aporta el SDK / qué aporta el producto

| SDK/Gateway (este repo) | Producto/UI (fuera del SDK) |
|---|---|
| Construcción/validación/cálculo de totales | Formularios UX, catálogos de negocio, permisos |
| Envío, estado, cancelación, descarga, correo, folios, RUC | Orquestación, colas, jobs, idempotencia, reconciliación |
| OpenAPI/Swagger/Postman/ejemplos | Pantallas, navegación, roles, aprobaciones |
| Normalización de payloads | Modelo de datos local, auditoría, almacenamiento de artefactos |
| Errores tipados/validación por campo | Mensajes UX, centro de incidencias, alertas |
