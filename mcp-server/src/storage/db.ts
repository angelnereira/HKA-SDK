import { Pool } from 'pg';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { config } from '../config.js';

export const pool = new Pool({ connectionString: config.databaseUrl, max: 10, idleTimeoutMillis: 30000 });

export async function initializeDatabase(): Promise<void> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const schemaPath = path.resolve(here, '../../db/schema.sql');
  const schema = await readFile(schemaPath, 'utf8');
  await pool.query(schema);
}

export interface HkaConnection {
  tenantId: string;
  ruc: string;
  environment: 'demo' | 'production';
  secretRef: string;
  status: string;
  lastValidatedAt: string | null;
  createdBy: string;
}

export async function createEnrollment(input: {
  tokenHash: string; tenantId: string; userSub: string; ruc: string;
  environment: 'demo' | 'production'; expiresAt: Date;
}): Promise<void> {
  await pool.query(
    `INSERT INTO hka_enrollments(token_hash,tenant_id,user_sub,ruc,environment,expires_at)
     VALUES($1,$2,$3,$4,$5,$6)`,
    [input.tokenHash, input.tenantId, input.userSub, input.ruc, input.environment, input.expiresAt]
  );
}

export async function consumeEnrollment(tokenHash: string): Promise<{
  tenantId: string; userSub: string; ruc: string; environment: 'demo'|'production';
} | null> {
  const result = await pool.query(
    `DELETE FROM hka_enrollments WHERE token_hash=$1 AND expires_at > now()
     RETURNING tenant_id,user_sub,ruc,environment`, [tokenHash]
  );
  const row = result.rows[0];
  if (!row) return null;
  return { tenantId: row.tenant_id, userSub: row.user_sub, ruc: row.ruc, environment: row.environment };
}

export async function upsertConnection(input: {
  tenantId: string; ruc: string; environment: 'demo'|'production'; secretRef: string; createdBy: string;
}): Promise<void> {
  await pool.query(
    `INSERT INTO hka_connections(tenant_id,ruc,environment,secret_ref,status,last_validated_at,created_by)
     VALUES($1,$2,$3,$4,'connected',now(),$5)
     ON CONFLICT(tenant_id,ruc,environment) DO UPDATE SET
       secret_ref=EXCLUDED.secret_ref,status='connected',last_validated_at=now(),
       last_error_code=NULL,updated_at=now()`,
    [input.tenantId,input.ruc,input.environment,input.secretRef,input.createdBy]
  );
}

export async function getConnection(tenantId: string, ruc: string, environment: 'demo'|'production'): Promise<HkaConnection | null> {
  const result = await pool.query(
    `SELECT tenant_id,ruc,environment,secret_ref,status,last_validated_at,created_by
     FROM hka_connections WHERE tenant_id=$1 AND ruc=$2 AND environment=$3`,
    [tenantId,ruc,environment]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    tenantId: row.tenant_id, ruc: row.ruc, environment: row.environment,
    secretRef: row.secret_ref, status: row.status,
    lastValidatedAt: row.last_validated_at ? new Date(row.last_validated_at).toISOString() : null,
    createdBy: row.created_by
  };
}

export async function deleteConnection(tenantId: string, ruc: string, environment: 'demo'|'production'): Promise<HkaConnection | null> {
  const result = await pool.query(
    `DELETE FROM hka_connections WHERE tenant_id=$1 AND ruc=$2 AND environment=$3
     RETURNING tenant_id,ruc,environment,secret_ref,status,last_validated_at,created_by`,
    [tenantId,ruc,environment]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    tenantId: row.tenant_id, ruc: row.ruc, environment: row.environment,
    secretRef: row.secret_ref, status: row.status,
    lastValidatedAt: row.last_validated_at ? new Date(row.last_validated_at).toISOString() : null,
    createdBy: row.created_by
  };
}

export async function audit(input: {
  tenantId: string; userSub: string; ruc?: string; environment?: string;
  action: string; outcome: string; correlationId?: string; details?: Record<string, unknown>;
}): Promise<void> {
  await pool.query(
    `INSERT INTO hka_audit_events(tenant_id,user_sub,ruc,environment,action,outcome,correlation_id,details)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
    [input.tenantId,input.userSub,input.ruc ?? null,input.environment ?? null,input.action,input.outcome,
     input.correlationId ?? null,JSON.stringify(input.details ?? {})]
  );
}
