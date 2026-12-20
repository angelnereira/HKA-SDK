import { createHash, randomBytes } from 'node:crypto';
import * as z from 'zod/v4';
import { McpServer } from '@modelcontextprotocol/server';
import { getCaller, requireScope } from '../auth/caller.js';
import { config } from '../config.js';
import { HkaApiError, HkaClient } from '../hka/client.js';
import { audit, createEnrollment, deleteConnection, getConnection } from '../storage/db.js';
import { secretStore } from '../storage/secret-store.js';

const environmentSchema = z.enum(['demo','production']);
const rucSchema = z.string().trim().min(3).max(32);

async function getConnectedClient(tenantId: string, ruc: string, environment: 'demo'|'production') {
  const connection = await getConnection(tenantId, ruc, environment);
  if (!connection || connection.status !== 'connected') throw new Error('Este RUC no tiene conexión HKA activa en el ambiente solicitado.');
  const credentials = await secretStore.get(connection.secretRef);
  return { connection, client: new HkaClient(credentials, environment, connection.secretRef) };
}
const toText = (data: unknown) => JSON.stringify(data, null, 2);

export function buildMcpServer(): McpServer {
  const server = new McpServer({ name: 'tfhka-panama', version: '0.1.0' });

  server.registerTool('hka_connection_start', {
    description: 'Inicia la vinculación de una empresa con The Factory HKA. No recibe credenciales como argumentos MCP; genera un enlace HTTPS temporal para que el usuario las introduzca directamente en el portal seguro.',
    inputSchema: z.object({ ruc: rucSchema, environment: environmentSchema })
  }, async ({ ruc, environment }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo);
    requireScope(caller, 'hka:connect');
    const token = randomBytes(32).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const expiresAt = new Date(Date.now() + config.enrollmentTtlMinutes * 60_000);
    await createEnrollment({ tokenHash, tenantId: caller.tenantId, userSub: caller.subject, ruc, environment, expiresAt });
    const setupUrl = `${config.publicBaseUrl.replace(/\/$/, '')}/connect/hka#token=${token}`;
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc, environment, action: 'hka.connection.start', outcome: 'pending' });
    return { content: [{ type: 'text', text: toText({ status: 'pending_user_action', setupUrl, expiresAt: expiresAt.toISOString(), instructions: 'Abra el enlace, introduzca las credenciales HKA en el portal seguro y luego consulte hka_connection_status. No copie las credenciales en el chat.' }) }] };
  });

  server.registerTool('hka_connection_status', {
    description: 'Consulta el estado de la conexión HKA asociada al RUC y ambiente del tenant autenticado. Devuelve solo metadatos, nunca secretos ni JWT.',
    inputSchema: z.object({ ruc: rucSchema, environment: environmentSchema })
  }, async ({ ruc, environment }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:read');
    const connection = await getConnection(caller.tenantId, ruc, environment);
    return { content: [{ type: 'text', text: toText(connection ? {
      connected: connection.status === 'connected', ruc: maskRuc(connection.ruc),
      environment: connection.environment, status: connection.status,
      lastValidatedAt: connection.lastValidatedAt
    } : { connected: false, ruc: maskRuc(ruc), environment, status: 'not_configured' }) }] };
  });

  server.registerTool('hka_connection_test', {
    description: 'Comprueba el método Autenticacion REST de HKA y la vigencia del JWT sin devolverlo. Esta prueba no certifica los encabezados Token Empresa/Token Password.',
    inputSchema: z.object({ ruc: rucSchema, environment: environmentSchema })
  }, async ({ ruc, environment }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:connect');
    const { client } = await getConnectedClient(caller.tenantId, ruc, environment);
    try {
      const result = await client.authenticate();
      await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc, environment, action: 'hka.connection.test', outcome: 'success' });
      return { content: [{ type: 'text', text: toText({ ...result, companyCredentialHeaders: 'not_verified', note: 'La autenticación JWT respondió correctamente. Falta validar el transporte de Token Empresa/Token Password con la colección oficial vigente.' }) }] };
    } catch (error) {
      await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc, environment, action: 'hka.connection.test', outcome: 'failed', details: { error: safeError(error) } });
      throw error;
    }
  });

  server.registerTool('hka_disconnect', {
    description: 'Desconecta el RUC del ambiente indicado y elimina su secreto del almacén. Requiere permiso hka:connect y confirmación explícita.',
    inputSchema: z.object({ ruc: rucSchema, environment: environmentSchema, confirm: z.literal(true) })
  }, async ({ ruc, environment }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:connect');
    const existing = await getConnection(caller.tenantId, ruc, environment);
    if (!existing) return { content: [{ type: 'text', text: 'No existía una conexión para ese RUC y ambiente.' }] };
    // Delete the secret first. If the vault is unavailable, retain the DB reference so an operator can retry.
    await secretStore.delete(existing.secretRef);
    await deleteConnection(caller.tenantId, ruc, environment);
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc, environment, action: 'hka.connection.disconnect', outcome: 'success' });
    return { content: [{ type: 'text', text: 'Conexión desconectada y secreto eliminado del almacén.' }] };
  });

  server.registerTool('hka_lookup_ruc_dv', {
    description: 'Consulta un RUC y dígito verificador mediante ConsultaRucDv.',
    inputSchema: z.object({ rucEmisor: rucSchema, environment: environmentSchema, tipoRuc: z.string().min(1).max(8), rucConsultar: rucSchema })
  }, async ({ rucEmisor, environment, tipoRuc, rucConsultar }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:read');
    const { client } = await getConnectedClient(caller.tenantId, rucEmisor, environment);
    const result = await client.lookupRucDv({ tipoRuc, ruc: rucConsultar });
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.lookup_ruc_dv', outcome: 'success' });
    return { content: [{ type: 'text', text: toText(result) }] };
  });

  server.registerTool('hka_get_document_status', {
    description: 'Consulta el estado de una factura o documento fiscal por su identidad fiscal utilizando EstadoDocumento.',
    inputSchema: z.object({
      rucEmisor: rucSchema, environment: environmentSchema,
      codigoSucursalEmisor: z.string().min(1), numeroDocumentoFiscal: z.string().min(1),
      puntoFacturacionFiscal: z.string().min(1), tipoDocumento: z.string().min(1),
      tipoEmision: z.string().min(1), serialDispositivo: z.string().optional()
    })
  }, async (input, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:read');
    const { client } = await getConnectedClient(caller.tenantId, input.rucEmisor, input.environment);
    const { rucEmisor, environment, ...payload } = input;
    const result = await client.getDocumentStatus(payload);
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.document.status', outcome: 'success' });
    return { content: [{ type: 'text', text: toText(result) }] };
  });

  server.registerTool('hka_list_documents', {
    description: 'Lista documentos HKA para conciliación. Ventana máxima de siete días calendario. Si HKA devuelve código 203, esperar al menos 30 segundos antes de reintentar.',
    inputSchema: z.object({
      rucEmisor: rucSchema, environment: environmentSchema,
      codigoSucursal: z.string().min(1), ptoFacturacion: z.string().optional(), tipoDocumento: z.string().optional(),
      fechaInicio: z.string().optional(), fechaFin: z.string().min(1), paginaActual: z.number().int().min(1).default(1)
    })
  }, async (input, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:read');
    validateDateWindow(input.fechaInicio, input.fechaFin);
    const { client } = await getConnectedClient(caller.tenantId, input.rucEmisor, input.environment);
    const { rucEmisor, environment, ...payload } = input;
    try {
      const result = await client.listDocuments(payload);
      await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.documents.list', outcome: 'success' });
      return { content: [{ type: 'text', text: toText(result) }] };
    } catch (error) {
      if (error instanceof HkaApiError && error.code === '203') {
        throw new Error('HKA rate limit: espere al menos 30 segundos antes de reintentar. No repita automáticamente.');
      }
      throw error;
    }
  });

  server.registerTool('hka_get_remaining_folios', {
    description: 'Consulta licencia y folios totales, utilizados y disponibles del contribuyente.',
    inputSchema: z.object({ rucEmisor: rucSchema, environment: environmentSchema })
  }, async ({ rucEmisor, environment }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:read');
    const { client } = await getConnectedClient(caller.tenantId, rucEmisor, environment);
    const result = await client.remainingFolios();
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.folios.remaining', outcome: 'success' });
    return { content: [{ type: 'text', text: toText(result) }] };
  });

  server.registerTool('hka_track_emails', {
    description: 'Consulta trazabilidad de correos enviados para un CUFE mediante RastrearCorreos.',
    inputSchema: z.object({ rucEmisor: rucSchema, environment: environmentSchema, cufe: z.string().min(1) })
  }, async ({ rucEmisor, environment, cufe }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:read');
    const { client } = await getConnectedClient(caller.tenantId, rucEmisor, environment);
    const result = await client.trackEmails({ cufe });
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.email.track', outcome: 'success' });
    return { content: [{ type: 'text', text: toText(result) }] };
  });

  server.registerTool('hka_download_document', {
    description: 'Solicita a HKA el XML o PDF de un documento por CUFE. El proveedor puede responder Archivo en Base64; no registrar ni reproducir el contenido sin necesidad.',
    inputSchema: z.object({ rucEmisor: rucSchema, environment: environmentSchema, cufe: z.string().min(1), tipoArchivo: z.enum(['XML','PDF']), numeroDocumento: z.string().optional() })
  }, async ({ rucEmisor, environment, cufe, tipoArchivo, numeroDocumento }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:read');
    const { client } = await getConnectedClient(caller.tenantId, rucEmisor, environment);
    const result = await client.download({ cufe, tipoArchivo, ...(numeroDocumento ? { numeroDocumento } : {}) });
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.document.download', outcome: 'success', details: { tipoArchivo } });
    return { content: [{ type: 'text', text: toText(result) }] };
  });

  // --- Guarded write operations (two-phase per spec: prepare -> human approval -> execute) ---
  server.registerTool('hka_build_document', {
    description: 'Validación local (dry-run) de documento fiscal. NO envía a HKA. Usa el gateway HKA-SDK (/v1/documents/build) cuando GATEWAY_URL está configurado; si no, devuelve el payload normalizado para validación manual.',
    inputSchema: z.object({ document: z.record(z.any()) })
  }, async ({ document }) => {
    // Safe: no fiscal side effect. If a gateway URL is configured, call it.
    const gw = process.env.HKA_GATEWAY_URL;
    if (gw) {
      const r = await fetch(`${gw.replace(/\/$/,'')}/v1/documents/build`, { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(document) });
      const text = await r.text();
      return { content: [{ type: 'text', text }] };
    }
    return { content: [{ type: 'text', text: toText({ mode:'dry-run-local-only', note:'Configure HKA_GATEWAY_URL para validación real vía SDK gateway (/v1/documents/build).', document }) }] };
  });

  server.registerTool('hka_prepare_send_document', {
    description: 'PREPARA (no ejecuta) emisión fiscal. Devuelve acción pendiente que requiere aprobación humana vinculada a hash del payload. Nunca ejecutar Enviar sin aprobación de un solo uso.',
    inputSchema: z.object({ rucEmisor: rucSchema, environment: environmentSchema, document: z.record(z.any()), reason: z.string().optional() })
  }, async ({ rucEmisor, environment, document, reason }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:write');
    const payloadHash = hashPayload(document);
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.document.send.prepare', outcome: 'pending_approval', details: { payloadHash } });
    return { content: [{ type: 'text', text: toText({ status:'PENDING_HUMAN_APPROVAL', operation:'Enviar', rucEmisor, environment, payloadHash, reason: reason ?? null, next:'Un humano autorizado debe aprobar esta operación de un solo uso (ligada a tenant/usuario/RUC/operación/hash/vencimiento) antes de ejecutar.' }) }] };
  });

  server.registerTool('hka_prepare_cancel_document', {
    description: 'PREPARA (no ejecuta) anulación. Requiere aprobación humana reforzada. La anulación no elimina la factura; debe confirmarse con EstadoDocumento después.',
    inputSchema: z.object({ rucEmisor: rucSchema, environment: environmentSchema, motivoAnulacion: z.string().min(1), datosDocumento: z.record(z.any()) })
  }, async ({ rucEmisor, environment, motivoAnulacion, datosDocumento }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:write');
    const payloadHash = hashPayload({ motivoAnulacion, datosDocumento });
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.document.cancel.prepare', outcome: 'pending_approval', details: { payloadHash } });
    return { content: [{ type: 'text', text: toText({ status:'PENDING_HUMAN_APPROVAL', operation:'Anulacion', rucEmisor, environment, payloadHash, warning:'Anulación != eliminación. Verificar elegibilidad y confirmar estado fiscal posterior.', next:'Aprobación humana reforzada de un solo uso requerida.' }) }] };
  });

  server.registerTool('hka_prepare_send_email', {
    description: 'PREPARA (no ejecuta) envío de correo de documento. Requiere aprobación humana/política antes de enviar.',
    inputSchema: z.object({ rucEmisor: rucSchema, environment: environmentSchema, cufe: z.string().min(1), correos: z.array(z.string().email()).min(1) })
  }, async ({ rucEmisor, environment, cufe, correos }, ctx) => {
    const caller = getCaller(ctx.http?.authInfo); requireScope(caller, 'hka:write');
    const payloadHash = hashPayload({ cufe, correos });
    await audit({ tenantId: caller.tenantId, userSub: caller.subject, ruc: rucEmisor, environment, action: 'hka.email.send.prepare', outcome: 'pending_approval', details: { payloadHash, count: correos.length } });
    return { content: [{ type: 'text', text: toText({ status:'PENDING_HUMAN_APPROVAL', operation:'EnvioCorreo', rucEmisor, environment, payloadHash, correosCount: correos.length, next:'Aprobación humana/política requerida antes de ejecutar EnvioCorreo.' }) }] };
  });

  server.registerResource('hka-capabilities', 'hka://capabilities', {
    description: 'Resumen de capacidades HKA y límites conocidos de la integración.', mimeType: 'text/markdown'
  }, async () => ({ contents: [{ uri: 'hka://capabilities', mimeType: 'text/markdown', text: capabilityText }] }));

  return server;
}

const capabilityText = `# TFHKA MCP capabilities

## Tools exposed
- Connection lifecycle: start, status, test, disconnect.
- Read operations: RUC/DV lookup, document status, document list, remaining folios, email tracking, XML/PDF download.
- Safe dry-run: hka_build_document (calls HKA-SDK gateway /v1/documents/build when HKA_GATEWAY_URL is set; no fiscal side effect).

## Protected write operations (two-phase)
- hka_prepare_send_document / hka_prepare_cancel_document / hka_prepare_send_email: PREPARE ONLY, return PENDING_HUMAN_APPROVAL + payload hash. Never execute fiscal side effects without human single-use approval bound to tenant/user/RUC/operation/hash/expiry.

## Known limits
- ListaDocumentos: maximum seven calendar days; pagination starts at page 1.
- HKA code 203: wait at least 30 seconds before retry.
- Public REST auth article shows Autenticacion with usuario/clave and returns token/expiracion.
- Company-token/password and JWT HTTP header names must be confirmed from the current HKA Postman collection.
- Separate states: technical / fiscal / delivery. On timeout/ambiguity: consult status before retrying send.
`;

function hashPayload(value: unknown): string {
  const json = JSON.stringify(value);
  // small deterministic hash (non-crypto fallback avoided; use Node crypto)
  const { createHash } = require('node:crypto');
  return createHash('sha256').update(json).digest('hex');
}
function maskRuc(value: string): string { return value.length > 4 ? `${value.slice(0,2)}••••${value.slice(-2)}` : '••••'; }
function safeError(error: unknown): string { return error instanceof Error ? error.message.slice(0, 160) : 'unknown'; }
function validateDateWindow(start?: string, end?: string): void {
  const endMs = Date.parse(end ?? '');
  const startMs = Date.parse(start ?? end ?? '');
  if (!Number.isFinite(endMs) || !Number.isFinite(startMs)) throw new Error('fechaInicio/fechaFin deben ser fechas ISO válidas');
  const toDay = (ms: number) => { const d = new Date(ms); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  const days = Math.floor((toDay(endMs) - toDay(startMs)) / 86400000);
  if (days < 0 || days > 7) throw new Error('HKA ListaDocumentos permite como máximo siete días calendario por consulta');
}
