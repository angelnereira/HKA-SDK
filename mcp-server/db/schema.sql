CREATE TABLE IF NOT EXISTS hka_connections (
  tenant_id TEXT NOT NULL,
  ruc TEXT NOT NULL,
  environment TEXT NOT NULL CHECK (environment IN ('demo','production')),
  secret_ref TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'connected',
  last_validated_at TIMESTAMPTZ,
  last_error_code TEXT,
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, ruc, environment)
);

CREATE TABLE IF NOT EXISTS hka_enrollments (
  token_hash TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  ruc TEXT NOT NULL,
  environment TEXT NOT NULL CHECK (environment IN ('demo','production')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_hka_enrollments_expiry ON hka_enrollments(expires_at);

CREATE TABLE IF NOT EXISTS hka_audit_events (
  id BIGSERIAL PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  user_sub TEXT NOT NULL,
  ruc TEXT,
  environment TEXT,
  action TEXT NOT NULL,
  outcome TEXT NOT NULL,
  correlation_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_hka_audit_tenant_created ON hka_audit_events(tenant_id, created_at DESC);
