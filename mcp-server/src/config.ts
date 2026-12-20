import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 3000),
  publicBaseUrl: required('PUBLIC_BASE_URL'),
  mcpServerUrl: required('MCP_SERVER_URL'),
  oidcIssuer: required('OIDC_ISSUER'),
  oidcDiscoveryUrl: required('OIDC_DISCOVERY_URL'),
  oidcAudience: required('OIDC_AUDIENCE'),
  oidcJwksUri: required('OIDC_JWKS_URI'),
  mcpRequiredScope: process.env.MCP_REQUIRED_SCOPE ?? 'hka:access',
  tenantClaim: process.env.TENANT_CLAIM ?? 'tenant_id',
  rolesClaim: process.env.ROLES_CLAIM ?? 'roles',
  databaseUrl: required('DATABASE_URL'),
  secretStoreMode: (process.env.SECRET_STORE_MODE ?? 'file') as 'file' | 'azure-key-vault',
  localSecretsDir: process.env.LOCAL_SECRETS_DIR ?? './.data/secrets',
  localMasterKeyBase64: process.env.LOCAL_MASTER_KEY_BASE64 ?? '',
  azureKeyVaultUrl: process.env.AZURE_KEY_VAULT_URL ?? '',
  hkaJwtHeaderName: process.env.HKA_JWT_HEADER_NAME ?? '',
  hkaJwtHeaderPrefix: process.env.HKA_JWT_HEADER_PREFIX ?? '',
  hkaCompanyTokenHeaderName: process.env.HKA_COMPANY_TOKEN_HEADER_NAME ?? '',
  hkaCompanyPasswordHeaderName: process.env.HKA_COMPANY_PASSWORD_HEADER_NAME ?? '',
  hkaHttpTimeoutMs: Number(process.env.HKA_HTTP_TIMEOUT_MS ?? 25000),
  hkaJwtRefreshSkewSeconds: Number(process.env.HKA_JWT_REFRESH_SKEW_SECONDS ?? 60),
  enrollmentTtlMinutes: Number(process.env.ENROLLMENT_TTL_MINUTES ?? 15)
};

if (config.nodeEnv === 'production') {
  for (const [name, value] of [['PUBLIC_BASE_URL', config.publicBaseUrl], ['MCP_SERVER_URL', config.mcpServerUrl]] as const) {
    if (!value.startsWith('https://')) throw new Error(`${name} must use HTTPS in production`);
  }
}

if (config.secretStoreMode === 'file') {
  const key = Buffer.from(config.localMasterKeyBase64, 'base64');
  if (key.length !== 32) throw new Error('LOCAL_MASTER_KEY_BASE64 must decode to exactly 32 bytes');
}
if (config.secretStoreMode === 'azure-key-vault' && !config.azureKeyVaultUrl) {
  throw new Error('AZURE_KEY_VAULT_URL is required when SECRET_STORE_MODE=azure-key-vault');
}
