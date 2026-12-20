import type { Express, Request, Response } from 'express';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeSecretRef, secretStore } from '../storage/secret-store.js';
import { consumeEnrollment, upsertConnection, audit } from '../storage/db.js';
import { HkaClient } from '../hka/client.js';
import { config } from '../config.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export function registerEnrollmentRoutes(app: Express): void {
  app.get('/connect/hka', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
    res.sendFile(path.resolve(here, '../../public/connect.html'));
  });

  app.get('/connect/status', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.type('html').send('<!doctype html><html lang="es"><meta charset="utf-8"><title>TFHKA MCP</title><body><h1>Conexión procesada</h1><p>Regrese al cliente MCP y consulte el estado de la conexión.</p></body></html>');
  });

  app.post('/v1/hka/enrollments/complete', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Pragma', 'no-cache');
    try {
      const token = req.header('X-HKA-Enrollment');
      if (!token || token.length < 40 || token.length > 200) return res.status(401).json({ error: 'enrollment_invalid' });
      const tokenHash = createHash('sha256').update(token).digest('hex');
      // Single-use token is consumed before processing secrets. Start a new enrollment after any failed attempt.
      const enrollment = await consumeEnrollment(tokenHash);
      if (!enrollment) return res.status(410).json({ error: 'enrollment_expired_or_used' });

      const body = req.body as Record<string, unknown>;
      const credentials = {
        companyToken: requiredString(body.companyToken, 'companyToken'),
        companyTokenPassword: requiredString(body.companyTokenPassword, 'companyTokenPassword'),
        apiUsername: requiredString(body.apiUsername, 'apiUsername'),
        apiPassword: requiredString(body.apiPassword, 'apiPassword')
      };
      // Check the public HKA JWT-generation contract before persistence. Do not return the JWT to the browser.
      const secretRef = makeSecretRef(enrollment.tenantId, enrollment.ruc, enrollment.environment);
      const client = new HkaClient(credentials, enrollment.environment, secretRef);
      const check = await client.authenticate();
      await secretStore.put(secretRef, credentials);
      await upsertConnection({ tenantId: enrollment.tenantId, ruc: enrollment.ruc, environment: enrollment.environment, secretRef, createdBy: enrollment.userSub });
      await audit({ tenantId: enrollment.tenantId, userSub: enrollment.userSub, ruc: enrollment.ruc, environment: enrollment.environment, action: 'hka.credentials.enroll', outcome: 'success' });
      return res.status(201).json({ status: 'connected', ruc: maskRuc(enrollment.ruc), environment: enrollment.environment, jwtExpiresAt: check.expiresAt });
    } catch (error) {
      // Never log or echo request bodies: they contain secrets.
      const message = error instanceof Error ? error.message : 'unknown';
      return res.status(400).json({ error: 'credential_validation_failed', message: message.slice(0, 180), instruction: 'Inicie una nueva conexión e intente otra vez. No envíe credenciales por el chat.' });
    }
  });
}

function requiredString(value: unknown, name: string): string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 2048) throw new Error(`Invalid ${name}`);
  return value;
}
function maskRuc(value: string): string { return value.length > 4 ? `${value.slice(0,2)}••••${value.slice(-2)}` : '••••'; }
