import { createMcpExpressApp, getOAuthProtectedResourceMetadataUrl, mcpAuthMetadataRouter, requireBearerAuth } from '@modelcontextprotocol/express';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyAccessToken, loadOidcMetadata } from './auth/oidc.js';
import { config } from './config.js';
import { buildMcpServer } from './mcp/tools.js';
import { initializeDatabase, pool } from './storage/db.js';
import { registerEnrollmentRoutes } from './web/enrollment.js';

const here = path.dirname(fileURLToPath(import.meta.url));

async function main(): Promise<void> {
  await initializeDatabase();
  const oauthMetadata = await loadOidcMetadata();
  const mcpServerUrl = new URL(config.mcpServerUrl);
  const resourceMetadataUrl = getOAuthProtectedResourceMetadataUrl(mcpServerUrl);
  const app = createMcpExpressApp({
    host: '0.0.0.0',
    allowedHosts: [mcpServerUrl.host]
  });

  app.use(mcpAuthMetadataRouter({ oauthMetadata: oauthMetadata as never, resourceServerUrl: mcpServerUrl }));
  registerEnrollmentRoutes(app);
  app.use('/assets', express.static(path.resolve(here, '../public'), {
    fallthrough: false,
    etag: false,
    lastModified: false,
    setHeaders(res) { res.setHeader('Cache-Control', 'no-store'); }
  }));

  app.get('/healthz', (_req, res) => res.status(200).json({ status: 'ok', service: 'tfhka-mcp' }));
  const auth = requireBearerAuth({
    verifier: { verifyAccessToken },
    requiredScopes: [config.mcpRequiredScope],
    expectedResource: mcpServerUrl,
    resourceMetadataUrl
  });
  const handler = createMcpHandler(buildMcpServer);
  const nodeHandler = toNodeHandler(handler);
  app.all('/mcp', auth, (req, res) => void nodeHandler(req, res, req.body));

  const server = app.listen(config.port, '0.0.0.0', () => {
    process.stdout.write(`TFHKA MCP listening on port ${config.port}\n`);
  });
  const shutdown = async () => {
    server.close();
    await pool.end();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'unknown startup failure';
  process.stderr.write(`TFHKA MCP startup failed: ${message}\n`);
  process.exit(1);
});
