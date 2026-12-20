import { decodeJwt } from 'jose';
import { config } from '../config.js';

export interface Caller {
  subject: string;
  tenantId: string;
  scopes: string[];
  roles: string[];
}

export function getCaller(authInfo: { token: string; scopes: string[] } | undefined): Caller {
  if (!authInfo?.token) throw new Error('Authenticated MCP context is missing');
  // Safe to decode here: the request has already passed signature/issuer/audience validation middleware.
  const claims = decodeJwt(authInfo.token) as Record<string, unknown>;
  const tenantId = claims[config.tenantClaim];
  const subject = claims.sub;
  if (typeof tenantId !== 'string' || !tenantId || typeof subject !== 'string' || !subject) {
    throw new Error(`Verified token must include sub and ${config.tenantClaim}`);
  }
  const rawRoles = claims[config.rolesClaim];
  const roles = Array.isArray(rawRoles) ? rawRoles.filter((v): v is string => typeof v === 'string') : [];
  return { subject, tenantId, scopes: authInfo.scopes ?? [], roles };
}

export function requireScope(caller: Caller, scope: string): void {
  if (!caller.scopes.includes(scope) && !caller.roles.includes('hka-admin')) {
    throw new Error(`Missing required permission: ${scope}`);
  }
}
