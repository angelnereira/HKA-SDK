import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { OAuthTokenVerifier } from '@modelcontextprotocol/express';
import type { AuthInfo } from '@modelcontextprotocol/server';
import { config } from '../config.js';

const jwks = createRemoteJWKSet(new URL(config.oidcJwksUri));

export const verifyAccessToken: OAuthTokenVerifier['verifyAccessToken'] = async (token: string): Promise<AuthInfo> => {
  const { payload } = await jwtVerify(token, jwks, {
    issuer: config.oidcIssuer,
    audience: config.oidcAudience,
    algorithms: ['RS256', 'ES256']
  });
  if (!payload.sub || typeof payload.exp !== 'number') {
    throw new Error('Access token is missing required sub/exp claims');
  }
  const scopes = getScopes(payload);
  return {
    token,
    clientId: payload.sub,
    scopes,
    expiresAt: payload.exp,
    resource: new URL(config.mcpServerUrl)
  };
};

function getScopes(payload: JWTPayload): string[] {
  const scp = payload.scp;
  const scope = payload.scope;
  const values = [
    ...(typeof scp === 'string' ? scp.split(' ') : []),
    ...(typeof scope === 'string' ? scope.split(' ') : [])
  ];
  return [...new Set(values.filter(Boolean))];
}

export async function loadOidcMetadata(): Promise<Record<string, unknown>> {
  const response = await fetch(config.oidcDiscoveryUrl, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`OIDC discovery failed with HTTP ${response.status}`);
  const metadata = await response.json() as Record<string, unknown>;
  if (metadata.issuer !== config.oidcIssuer) throw new Error('OIDC discovery issuer does not match OIDC_ISSUER');
  if (!metadata.authorization_endpoint || !metadata.token_endpoint || !metadata.jwks_uri) {
    throw new Error('OIDC discovery metadata is missing required OAuth/OIDC endpoints');
  }
  return metadata;
}
