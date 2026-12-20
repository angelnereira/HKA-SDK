import type { HkaCredentials } from '../storage/secret-store.js';
import { config } from '../config.js';

type HkaEnvironment = 'demo' | 'production';
type JsonObject = Record<string, unknown>;

interface JwtCacheEntry { token: string; expiresAtMs: number }
const jwtCache = new Map<string, JwtCacheEntry>();

const BASE_URLS: Record<HkaEnvironment, string> = {
  demo: 'https://demointegracion.thefactoryhka.com.pa/api',
  production: 'https://integracion.thefactoryhka.com.pa/api'
};

export class HkaApiError extends Error {
  constructor(message: string, readonly operation: string, readonly code?: string, readonly httpStatus?: number) {
    super(message);
    this.name = 'HkaApiError';
  }
}

export class HkaClient {
  constructor(private readonly credentials: HkaCredentials, private readonly environment: HkaEnvironment, private readonly cacheKey: string) {}

  async authenticate(): Promise<{ authenticated: true; expiresAt: string }> {
    const result = await this.obtainJwt(true);
    return { authenticated: true, expiresAt: new Date(result.expiresAtMs).toISOString() };
  }

  async lookupRucDv(input: { tipoRuc: string; ruc: string }): Promise<unknown> {
    return this.post('ConsultaRucDv', input);
  }

  async getDocumentStatus(input: {
    codigoSucursalEmisor: string; numeroDocumentoFiscal: string; puntoFacturacionFiscal: string;
    tipoDocumento: string; tipoEmision: string; serialDispositivo?: string;
  }): Promise<unknown> { return this.post('EstadoDocumento', input); }

  async listDocuments(input: JsonObject): Promise<unknown> { return this.post('ListaDocumentos', input); }
  async trackEmails(input: { cufe: string }): Promise<unknown> { return this.post('RastrearCorreos', input); }

  async remainingFolios(): Promise<unknown> {
    const token = await this.obtainJwt();
    const headers = this.buildHeaders(token.token);
    const response = await fetch(`${BASE_URLS[this.environment]}/FoliosRestantes`, {
      method: 'GET', headers, signal: AbortSignal.timeout(config.hkaHttpTimeoutMs)
    });
    return this.readResponse(response, 'FoliosRestantes');
  }

  async download(input: { cufe: string; tipoArchivo: 'XML'|'PDF'; numeroDocumento?: string }): Promise<unknown> {
    return this.post('Descarga', input);
  }

  async sendEmail(input: { cufe: string; correos: string[] }): Promise<unknown> {
    return this.post('EnvioCorreo', input);
  }

  async annul(input: JsonObject): Promise<unknown> { return this.post('Anulacion', input); }
  async submitDocument(input: JsonObject): Promise<unknown> { return this.post('Enviar', input); }

  private async post(method: string, body: JsonObject): Promise<unknown> {
    const token = await this.obtainJwt();
    const headers = this.buildHeaders(token.token);
    headers.set('Content-Type', 'application/json');
    headers.set('Accept', 'application/json');
    const response = await fetch(`${BASE_URLS[this.environment]}/${method}`, {
      method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(config.hkaHttpTimeoutMs)
    });
    return this.readResponse(response, method);
  }

  private async obtainJwt(forceRefresh = false): Promise<JwtCacheEntry> {
    const cached = jwtCache.get(this.cacheKey);
    const refreshMargin = config.hkaJwtRefreshSkewSeconds * 1000;
    if (!forceRefresh && cached && cached.expiresAtMs - Date.now() > refreshMargin) return cached;

    const response = await fetch(`${BASE_URLS[this.environment]}/Autenticacion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ usuario: this.credentials.apiUsername, clave: this.credentials.apiPassword }),
      signal: AbortSignal.timeout(config.hkaHttpTimeoutMs)
    });
    const data = await this.readResponse(response, 'Autenticacion') as Record<string, unknown>;
    const code = String(data.codigo ?? data.Codigo ?? '');
    if (code !== '200' || typeof data.token !== 'string' || typeof data.expiracion !== 'string') {
      throw new HkaApiError('HKA authentication failed; verify the API login credentials and environment', 'Autenticacion', code || undefined, response.status);
    }
    const expiresAtMs = Date.parse(data.expiracion);
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      throw new HkaApiError('HKA returned an invalid or expired JWT expiration value', 'Autenticacion', code, response.status);
    }
    const entry = { token: data.token, expiresAtMs };
    jwtCache.set(this.cacheKey, entry);
    return entry;
  }

  private buildHeaders(jwt: string): Headers {
    const missing = [
      ['HKA_JWT_HEADER_NAME', config.hkaJwtHeaderName],
      ['HKA_COMPANY_TOKEN_HEADER_NAME', config.hkaCompanyTokenHeaderName],
      ['HKA_COMPANY_PASSWORD_HEADER_NAME', config.hkaCompanyPasswordHeaderName]
    ].filter(([, value]) => !value).map(([name]) => name);
    if (missing.length) {
      throw new Error(`HKA transport contract is not configured. Confirm the current Postman collection and set: ${missing.join(', ')}`);
    }
    const headers = new Headers();
    headers.set(config.hkaJwtHeaderName, `${config.hkaJwtHeaderPrefix}${jwt}`);
    headers.set(config.hkaCompanyTokenHeaderName, this.credentials.companyToken);
    headers.set(config.hkaCompanyPasswordHeaderName, this.credentials.companyTokenPassword);
    return headers;
  }

  private async readResponse(response: Response, operation: string): Promise<unknown> {
    const text = await response.text();
    let data: unknown;
    try { data = text ? JSON.parse(text) : {}; }
    catch { throw new HkaApiError(`HKA ${operation} returned a non-JSON response`, operation, undefined, response.status); }
    if (!response.ok) throw new HkaApiError(`HKA ${operation} returned HTTP ${response.status}`, operation, undefined, response.status);
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      const code = record.codigo ?? record.Codigo;
      if (code !== undefined && !['0','200'].includes(String(code))) {
        const message = String(record.mensaje ?? record.Mensaje ?? 'HKA returned a non-success response');
        throw new HkaApiError(message, operation, String(code), response.status);
      }
    }
    return data;
  }
}

export function getHkaBaseUrl(environment: HkaEnvironment): string { return BASE_URLS[environment]; }
