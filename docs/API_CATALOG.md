# Catálogo de APIs — HKA-SDK (Panamá)

> **Corte documental:** 2026-12-19. Fuente primaria: HelpDesk/FelWiki/The Factory HKA y DGI (ver informe PDF adjunto).  
> **Regla:** no inventar campos/headers no confirmados; lo pendiente se marca como `PENDIENTE CONFIRMAR`.

## Mapa de superficies (no confundir)

| Superficie | Quién la consume | Auth | Uso |
|---|---|---|---|
| **Gateway HKA-SDK (este repo)** | Tu app / IA / backend / serverless | `X-HKA-Token-Empresa` + `X-HKA-Token-Password` por request | Contrato recomendado: JSON simple, calcula totales, valida antes de enviar. |
| **HKA REST proveedor** | Integrador → The Factory HKA | JWT (obtenido en `/Autenticacion`) + credenciales HKA | API moderna upstream. |
| **HKA SOAP proveedor** | Integrador → The Factory HKA | `TokenEmpresa` + `TokenPassword` por operación SOAP | API legado upstream (WSDL). |
| **PAC-DGI (fiscal)** | PAC → DGI | Certificado digital + XML firmado | **No es para ERP del contribuyente** salvo proyecto PAC directo. |

## 0) Flujos UI / orquestación (SDK puro)

Este repo es **SDK/gateway, no UI**. Para interfaces de usuario, usar los flujos y estados definidos en:
- [`docs/UX_WORKFLOWS.md`](./UX_WORKFLOWS.md) (workflows, estados técnico/fiscal/entrega, reglas anti-duplicidad)
- [`docs/workflows.catalog.json`](./workflows.catalog.json) (catálogo machine-readable)

## 1) Gateway HKA-SDK (este proyecto)

- Spec: [`openapi.yaml`](../openapi.yaml) (OpenAPI 3.1) · [`swagger.json`](../swagger.json) (Swagger 2.0)
- Base local: `http://localhost:8080`
- Código: `gateway/`, `cmd/hka-gateway/`

| Método | Ruta | Auth | Descripción |
|---|---|---:|---|
| GET | `/healthz` | no | Liveness |
| POST | `/v1/documents/build` | no | Construye+valida+calcula totales (dry-run, no envía) |
| POST | `/v1/documents/send` | sí | Construye+valida+envía a HKA |
| POST | `/v1/documents/status` | sí | Estado por clave fiscal |
| POST | `/v1/documents/cancel` | sí | Anulación (motivo + clave) |
| POST | `/v1/documents/xml` | sí | Descarga XML firmado (Base64) |
| POST | `/v1/documents/pdf` | sí | Descarga CAFE PDF (Base64) |
| POST | `/v1/documents/email` | sí | Envía documento por correo |
| POST | `/v1/email/track` | sí | Rastreo de correo por CUFE |
| GET | `/v1/folios` | sí | Folios restantes |
| POST | `/v1/documents/list` | sí | Lista documentos (ventana <=7 días, paginación) |
| POST | `/v1/ruc/query` | sí | Consulta RUC/DV |
| GET | `/v1/catalog/provincias` | no | Provincias/comarcas |
| GET | `/v1/catalog/ubicacion/{code}` | no | Resuelve `provincia-distrito-corregimiento` |
| GET | `/v1/catalog/cufe/{cufe}` | no | Decodifica campos iniciales del CUFE |
| GET | `/v1/catalog/cpbs/{codigo}` | no | Consulta CPBS |
| POST | `/v1/catalog/itbms/suggest` | no | Sugiere tasa ITBMS (heurística) |

### Ejemplo mínimo (curl)

```bash
# Dry-run (sin credenciales, no envía a HKA)
curl -s http://localhost:8080/v1/documents/build \
  -H 'Content-Type: application/json' \
  -d '{"tipo":"01","numero":1,"punto":1,
       "cliente":{"tipo":"contribuyente","ruc":"155596713-2-2015","dv":"59","razonSocial":"Mi Cliente S.A.","direccion":"Ave. La Paz"},
       "items":[{"descripcion":"Servicio","cantidad":1,"precioUnitario":100,"tasaITBMS":"01"}]}'

# Envío real
curl -s http://localhost:8080/v1/documents/send \
  -H 'Content-Type: application/json' \
  -H "X-HKA-Token-Empresa: $HKA_TOKEN_EMPRESA" \
  -H "X-HKA-Token-Password: $HKA_TOKEN_PASSWORD" \
  -d @factura.json
```

## 2) API REST HKA proveedor (upstream)

- Spec de referencia: [`docs/api/openapi-hka-provider-rest.yaml`](api/openapi-hka-provider-rest.yaml)
- Demo: `https://demointegracion.thefactoryhka.com.pa/api/`
- Prod: `https://integracion.thefactoryhka.com.pa/api/`
- Auth: JWT vía `POST /Autenticacion` (ver [AUTHENTICATION.md](AUTHENTICATION.md)).

| Método (doc) | Ruta | Función | Notas |
|---|---|---|---|
| POST* | `/Autenticacion` | Obtener JWT | body `{usuario, clave}` |
| POST* | `/Enviar` | Emitir documento | body `{documento:{...}}` |
| POST* | `/EstadoDocumento` | Estado | clave fiscal |
| POST* | `/Anulacion` | Anular | motivo + datosDocumento |
| POST* | `/Descarga` | XML/PDF Base64 | `tipoArchivo: XML|PDF` |
| POST* | `/EnvioCorreo` | Enviar por correo | cufe + correos[] |
| POST* | `/RastrearCorreos` | Rastrear correo | por cufe |
| POST* | `/ConsultaRucDv` | Consulta RUC/DV | tipoRuc + ruc |
| POST*/JSON* | `/ListaDocumentos` | Listar docs | rango máx 7 días, paginado |
| GET | `/FoliosRestantes` | Folios | solo JWT |

\* Verbo exacto/headers confirmar con Postman oficial HKA.

## 3) Web Service SOAP HKA proveedor (upstream)

- Endpoint demo público observado: `https://demoemision.thefactoryhka.com.pa/ws/obj/v1.0/Service.svc` (ejemplo HKA). **Prod: confirmar con HKA**.
- Auth: `TokenEmpresa` + `TokenPassword` por llamada.
- Contrato: WSDL/XSD entregado por HKA (autoridad para tipos/longitudes).

| Operación | Función |
|---|---|
| `Enviar` | Emite/transmite documento; retorna CUFE/QR/protocolo |
| `EstadoDocumento` | Consulta estado |
| `AnulacionDocumento` / `Anulacion` | Solicita anulación |
| `DescargaXML` | XML firmado |
| `DescargaPDF` | CAFE PDF |
| `EnvioCorreo` | Envío por correo |
| `RastreoCorreo` | Rastreo de correo por CUFE |
| `FoliosRestantes` | Folios/licencia |
| `ConsultarRucDV` | Consulta RUC/DV |

> Las longitudes de campos en páginas SOAP públicas presentan inconsistencias entre operaciones; usar WSDL/XSD real.

## 4) PAC ↔ DGI (contexto, no ERP)

Operaciones (ficha técnica DGI): Recepción FE, Recepción de Eventos, ConsultaFE, Descarga de Criterios. Auth por certificado digital y XML firmado. **No invocar desde el ERP del cliente**; lo opera el PAC.

## Catálogo fiscal mínimo (DGI/HKA)

| Campo | Valores |
|---|---|
| `tipoDocumento` | 01 interna, 02 importación, 03 exportación, 04 NC ref, 05 ND ref, 06 NC gen, 07 ND gen, 08 zona franca, 09 reembolso, 10 extranjera |
| `tipoEmision` | 01 previa normal, 02 previa contingencia, 03 posterior normal, 04 posterior contingencia |
| `naturalezaOperacion` | 01 venta, 02 exportación, 10 transferencia, 11 devolución, 14 servicio, 20 compra, 21 importación, ... (ver ficha DGI) |
| `destinoOperacion` | 1=Panamá, 2=Extranjero |
| `tipoClienteFE` | 01 contribuyente, 02 consumidor final, 03 gobierno, 04 extranjero |
| `tasaITBMS` | 00 exento, 01 7%, 02 10%, 03 15% |

Códigos completos y reglas condicionales: ver `docs/CATALOGS.md`, `catalog/`, y ficha técnica DGI.
