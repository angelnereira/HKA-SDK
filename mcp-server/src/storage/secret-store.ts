import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes, createCipheriv, createDecipheriv, createHash } from 'node:crypto';
import { DefaultAzureCredential } from '@azure/identity';
import { SecretClient } from '@azure/keyvault-secrets';
import { config } from '../config.js';

export interface HkaCredentials {
  companyToken: string;
  companyTokenPassword: string;
  apiUsername: string;
  apiPassword: string;
}

export interface SecretStore {
  put(name: string, value: HkaCredentials): Promise<void>;
  get(name: string): Promise<HkaCredentials>;
  delete(name: string): Promise<void>;
}

class LocalEncryptedFileStore implements SecretStore {
  private readonly key = Buffer.from(config.localMasterKeyBase64, 'base64');
  constructor(private readonly dir: string) {}
  private file(name: string): string {
    if (!/^[a-z0-9-]{1,100}$/.test(name)) throw new Error('Invalid secret reference');
    return path.join(this.dir, `${name}.enc`);
  }
  async put(name: string, value: HkaCredentials): Promise<void> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
    const payload = JSON.stringify({ v: 1, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), data: ciphertext.toString('base64') });
    const target = this.file(name);
    const temp = `${target}.${randomBytes(6).toString('hex')}.tmp`;
    await writeFile(temp, payload, { mode: 0o600, flag: 'wx' });
    await rename(temp, target);
  }
  async get(name: string): Promise<HkaCredentials> {
    const raw = JSON.parse(await readFile(this.file(name), 'utf8')) as {v:number;iv:string;tag:string;data:string};
    if (raw.v !== 1) throw new Error('Unsupported encrypted secret format');
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(raw.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(raw.tag, 'base64'));
    const plaintext = Buffer.concat([decipher.update(Buffer.from(raw.data, 'base64')), decipher.final()]).toString('utf8');
    return JSON.parse(plaintext) as HkaCredentials;
  }
  async delete(name: string): Promise<void> {
    try { await unlink(this.file(name)); } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  }
}

class AzureKeyVaultSecretStore implements SecretStore {
  private readonly client = new SecretClient(config.azureKeyVaultUrl, new DefaultAzureCredential());
  async put(name: string, value: HkaCredentials): Promise<void> {
    await this.client.setSecret(name, JSON.stringify(value), { contentType: 'application/json', tags: { system: 'tfhka-mcp' } });
  }
  async get(name: string): Promise<HkaCredentials> {
    const secret = await this.client.getSecret(name);
    if (!secret.value) throw new Error('HKA credential secret is empty');
    return JSON.parse(secret.value) as HkaCredentials;
  }
  async delete(name: string): Promise<void> {
    const poller = await this.client.beginDeleteSecret(name);
    await poller.pollUntilDone();
  }
}

export const secretStore: SecretStore = config.secretStoreMode === 'azure-key-vault'
  ? new AzureKeyVaultSecretStore()
  : new LocalEncryptedFileStore(config.localSecretsDir);

export function makeSecretRef(tenantId: string, ruc: string, environment: string): string {
  // Hash keeps tenant IDs/RUCs out of vault secret names.
  const digest = createHash('sha256').update(`${tenantId}:${ruc}:${environment}`).digest('hex').slice(0, 48);
  return `hka-${digest}`;
}
