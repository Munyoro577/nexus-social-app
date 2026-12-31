import { createHash, randomBytes } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
const apiToken = process.env.CLOUDFLARE_API_TOKEN;
const workerName = 'nexus';
const databaseName = 'nexus-db';
const bucketName = 'nexus-media';
const apiBase = 'https://api.cloudflare.com/client/v4';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (!/^[a-f0-9]{32}$/i.test(accountId ?? '')) {
  throw new Error('Set the CLOUDFLARE_ACCOUNT_ID GitHub Actions variable to your 32-character account ID.');
}
if (!apiToken) {
  throw new Error('Set the CLOUDFLARE_API_TOKEN GitHub Actions secret before running this workflow.');
}

async function api(endpoint, {
  method = 'GET',
  body,
  headers = {},
  token = apiToken,
  rawBody = false,
} = {}) {
  const response = await fetch(`${apiBase}${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body === undefined || rawBody ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined ? undefined : rawBody ? body : JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.success) {
    const details = (result.errors ?? []).map((error) => error.message).join('; ');
    throw new Error(`Cloudflare API ${method} ${endpoint} failed (${response.status})${details ? `: ${details}` : ''}`);
  }
  return result.result;
}

async function ensureDatabase() {
  const databases = await api(`/accounts/${accountId}/d1/database?name=${encodeURIComponent(databaseName)}`);
  const database = databases.find((entry) => entry.name === databaseName)
    ?? await api(`/accounts/${accountId}/d1/database`, {
      method: 'POST',
      body: { name: databaseName },
    });

  const schema = await readFile(path.join(root, 'src/db/schema.sql'), 'utf8');
  for (const statement of schema.split(';').map((part) => part.trim()).filter(Boolean)) {
    await api(`/accounts/${accountId}/d1/database/${database.uuid}/query`, {
      method: 'POST',
      body: { sql: statement },
    });
  }
  return database;
}

async function ensureBucket() {
  const { buckets } = await api(`/accounts/${accountId}/r2/buckets`);
  if (!buckets.some((bucket) => bucket.name === bucketName)) {
    await api(`/accounts/${accountId}/r2/buckets`, {
      method: 'POST',
      body: { name: bucketName },
    });
  }
}

async function listFiles(directory, relative = '') {
  const entries = await readdir(directory);
  const files = [];
  for (const entry of entries) {
    const absolutePath = path.join(directory, entry);
    const relativePath = path.posix.join(relative, entry);
    const info = await stat(absolutePath);
    if (info.isDirectory()) files.push(...await listFiles(absolutePath, relativePath));
    else if (info.isFile()) files.push({ absolutePath, relativePath, size: info.size });
  }
  return files;
}

function contentType(filePath) {
  return ({
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain; charset=utf-8',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
  })[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream';
}

async function uploadAssets() {
  const files = await listFiles(path.join(root, 'out'));
  const manifest = {};
  const fileByHash = new Map();
  for (const file of files) {
    const contents = await readFile(file.absolutePath);
    const hash = createHash('sha256')
      .update(contents.toString('base64'))
      .update(path.extname(file.relativePath).slice(1))
      .digest('hex')
      .slice(0, 32);
    manifest[file.relativePath] = { hash, size: file.size };
    fileByHash.set(hash, { ...file, contentType: contentType(file.relativePath) });
  }

  const session = await api(`/accounts/${accountId}/workers/scripts/${workerName}/assets-upload-session`, {
    method: 'POST',
    body: { manifest },
  });
  let completionToken = session.jwt;

  for (const bucket of session.buckets) {
    const form = new FormData();
    for (const hash of bucket) {
      const file = fileByHash.get(hash);
      if (!file) throw new Error('Cloudflare requested an asset missing from the build output.');
      form.append(hash, new Blob([(await readFile(file.absolutePath)).toString('base64')], {
        type: file.contentType,
      }), hash);
    }
    const upload = await api(`/accounts/${accountId}/workers/assets/upload?base64=true`, {
      method: 'POST',
      body: form,
      token: session.jwt,
      rawBody: true,
    });
    completionToken = upload.jwt ?? completionToken;
  }
  if (!completionToken) throw new Error('Cloudflare did not return the asset upload completion token.');
  return completionToken;
}

async function deployWorker(databaseId, assetsJwt) {
  const workerBundle = await readFile(path.join(root, 'worker-bundle.mjs'));
  const metadata = {
    main_module: 'worker.mjs',
    compatibility_date: '2024-09-01',
    bindings: [
      { type: 'd1', name: 'DB', database_id: databaseId },
      { type: 'r2_bucket', name: 'MEDIA_BUCKET', bucket_name: bucketName },
      { type: 'assets', name: 'ASSETS' },
      { type: 'plain_text', name: 'ENVIRONMENT', text: 'production' },
      { type: 'plain_text', name: 'AI_PROVIDER', text: 'mock' },
      { type: 'plain_text', name: 'AUTH_PROVIDER', text: 'email' },
    ],
    assets: {
      jwt: assetsJwt,
      config: { run_worker_first: ['/api/*'] },
    },
  };
  const form = new FormData();
  form.set('metadata', JSON.stringify(metadata));
  form.set('worker.mjs', new Blob([workerBundle], { type: 'application/javascript+module' }), 'worker.mjs');
  await api(`/accounts/${accountId}/workers/scripts/${workerName}?bindings_inherit=strict`, {
    method: 'PUT',
    body: form,
    rawBody: true,
  });
}

async function main() {
  const database = await ensureDatabase();
  await ensureBucket();
  const assetsJwt = await uploadAssets();
  await deployWorker(database.uuid, assetsJwt);

  const secrets = await api(`/accounts/${accountId}/workers/scripts/${workerName}/secrets`);
  if (!secrets.some((secret) => secret.name === 'JWT_SECRET')) {
    await api(`/accounts/${accountId}/workers/scripts/${workerName}/secrets`, {
      method: 'PUT',
      body: {
        name: 'JWT_SECRET',
        text: randomBytes(48).toString('base64url'),
        type: 'secret_text',
      },
    });
  }

  const subdomain = await api(`/accounts/${accountId}/workers/subdomain`);
  await api(`/accounts/${accountId}/workers/scripts/${workerName}/subdomain`, {
    method: 'POST',
    body: { enabled: true, previews_enabled: false },
    headers: { 'Cloudflare-Workers-Script-Api-Date': '2025-08-01' },
  });
  console.log(`Deployment complete: https://${workerName}.${subdomain.subdomain}.workers.dev`);
}

await main();
