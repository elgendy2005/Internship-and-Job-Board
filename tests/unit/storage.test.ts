import { createServer, type IncomingMessage, type Server } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { assertSafeKey, getStorage, LocalDiskAdapter, Readable, S3Adapter, setStorageForTests, type StorageAdapter } from '@ijb/api/storage';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const UNSAFE_KEYS = [
  '',
  '../etc/passwd',
  'changelog/../../etc/passwd',
  'a..b',
  'changelog//x.png',
  '/etc/passwd',
  '.hidden',
  '-dash-first',
  'Changelog/X.png',
  'changelog\\x.png',
  'changelog/x y.png',
  'changelog/x.png?v=1',
  `a${'b'.repeat(251)}`,
];

async function readAll(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.from(c as Uint8Array));
  return Buffer.concat(chunks);
}

describe('assertSafeKey', () => {
  it('accepts server-generated keys', () => {
    for (const key of ['changelog/google-oauth/0a1b2c3d4e5f6a7b.png', 'a', 'x/y_z-1.webp', `a${'b'.repeat(250)}`]) {
      expect(() => assertSafeKey(key), key).not.toThrow();
    }
  });

  it('refuses traversal, absolute, empty, oversized and unusual keys', () => {
    for (const key of UNSAFE_KEYS) {
      expect(() => assertSafeKey(key), JSON.stringify(key)).toThrow('Invalid storage key');
    }
  });
});

describe('LocalDiskAdapter', () => {
  let root: string;
  let store: StorageAdapter;

  beforeEach(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'ijb-storage-unit-'));
    store = new LocalDiskAdapter(root);
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('writes nested keys to disk under the root and reads them back', async () => {
    const body = Buffer.from('png-bytes');
    await store.put('changelog/entry/one.png', body, 'image/png');
    expect(await readFile(path.join(root, 'changelog', 'entry', 'one.png'))).toEqual(body);
    expect(await store.get('changelog/entry/one.png')).toEqual(body);
    expect(await store.exists('changelog/entry/one.png')).toBe(true);
  });

  it('overwrites an existing key', async () => {
    await store.put('k.png', Buffer.from('first'), 'image/png');
    await store.put('k.png', Buffer.from('second'), 'image/png');
    expect((await store.get('k.png'))!.toString()).toBe('second');
  });

  it('returns null / false for keys that do not exist', async () => {
    expect(await store.get('changelog/missing.png')).toBeNull();
    expect(await store.stream('changelog/missing.png')).toBeNull();
    expect(await store.exists('changelog/missing.png')).toBe(false);
  });

  it('streams stored bytes', async () => {
    const body = Buffer.from('streamed content');
    await store.put('s/file.webp', body, 'image/webp');
    const s = await store.stream('s/file.webp');
    expect(s).toBeInstanceOf(Readable);
    expect(await readAll(s!)).toEqual(body);
  });

  it('treats directories as non-existent objects and does not swallow unexpected read errors', async () => {
    await store.put('dir/inner.png', Buffer.from('x'), 'image/png');
    expect(await store.exists('dir')).toBe(false);
    expect(await store.stream('dir')).toBeNull();
    await expect(store.get('dir')).rejects.toMatchObject({ code: 'EISDIR' });
  });

  it('deletes keys, and deleting a missing key is a no-op', async () => {
    await store.put('d/gone.png', Buffer.from('x'), 'image/png');
    await store.delete('d/gone.png');
    expect(await store.exists('d/gone.png')).toBe(false);
    expect(await store.get('d/gone.png')).toBeNull();
    await expect(store.delete('d/gone.png')).resolves.toBeUndefined();
  });

  it('refuses unsafe keys for every operation and never touches files outside the root', async () => {
    const outside = path.join(path.dirname(root), `${path.basename(root)}-outside.txt`);
    await writeFile(outside, 'secret');
    try {
      const rel = `../${path.basename(outside)}`;
      await expect(store.put(rel, Buffer.from('pwned'), 'text/plain')).rejects.toThrow('Invalid storage key');
      await expect(store.get(rel)).rejects.toThrow('Invalid storage key');
      await expect(store.delete(rel)).rejects.toThrow('Invalid storage key');
      // exists() (and stream(), which checks exists() first) report "absent" rather than throwing.
      expect(await store.exists(rel)).toBe(false);
      expect(await store.stream(rel)).toBeNull();
      expect(await readFile(outside, 'utf8')).toBe('secret');
    } finally {
      await rm(outside, { force: true });
    }
  });
});

/**
 * A tiny in-process, path-style S3 imitation on 127.0.0.1 so the real AWS SDK code path in
 * S3Adapter runs without any network access or real bucket.
 */
interface FakeS3 {
  server: Server;
  endpoint: string;
  objects: Map<string, { body: Buffer; contentType: string }>;
  requests: { method: string; url: string; authorization: string }[];
}

const s3Error = (code: string) => `<?xml version="1.0" encoding="UTF-8"?><Error><Code>${code}</Code><Message>${code}</Message><RequestId>1</RequestId></Error>`;

async function body(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  return Buffer.concat(chunks);
}

async function startFakeS3(): Promise<FakeS3> {
  const objects = new Map<string, { body: Buffer; contentType: string }>();
  const requests: FakeS3['requests'] = [];
  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const objectPath = decodeURIComponent(url.pathname);
      requests.push({ method: req.method ?? '', url: objectPath, authorization: String(req.headers.authorization ?? '') });
      const payload = await body(req);
      const denied = objectPath.endsWith('/forbidden.png');
      if (denied) {
        res.writeHead(403, { 'content-type': 'application/xml' });
        res.end(req.method === 'HEAD' ? undefined : s3Error('AccessDenied'));
        return;
      }
      const found = objects.get(objectPath);
      switch (req.method) {
        case 'PUT':
          objects.set(objectPath, { body: payload, contentType: String(req.headers['content-type'] ?? '') });
          res.writeHead(200, { etag: '"etag"' });
          res.end();
          return;
        case 'GET':
          if (!found) {
            res.writeHead(404, { 'content-type': 'application/xml' });
            res.end(s3Error('NoSuchKey'));
            return;
          }
          res.writeHead(200, { 'content-type': found.contentType, 'content-length': String(found.body.length) });
          res.end(found.body);
          return;
        case 'HEAD':
          res.writeHead(found ? 200 : 404, found ? { 'content-length': String(found.body.length) } : {});
          res.end();
          return;
        case 'DELETE':
          objects.delete(objectPath);
          res.writeHead(204);
          res.end();
          return;
        default:
          res.writeHead(405);
          res.end();
      }
    })();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return { server, endpoint: `http://127.0.0.1:${port}`, objects, requests };
}

describe('S3Adapter', () => {
  let fake: FakeS3;
  let s3: S3Adapter;

  beforeAll(async () => {
    fake = await startFakeS3();
    s3 = new S3Adapter({ endpoint: fake.endpoint, region: 'eu-test-1', bucket: 'shots', accessKeyId: 'AKIDTEST', secretAccessKey: 'secret' });
  });
  afterAll(async () => {
    await new Promise<void>((resolve) => fake.server.close(() => resolve()));
  });
  beforeEach(() => {
    fake.objects.clear();
    fake.requests.length = 0;
  });

  it('uploads with the content type, path-style addressing and signed credentials', async () => {
    await s3.put('changelog/entry/a.png', Buffer.from('png-data'), 'image/png');
    expect(fake.objects.get('/shots/changelog/entry/a.png')).toEqual({ body: Buffer.from('png-data'), contentType: 'image/png' });
    const put = fake.requests.find((r) => r.method === 'PUT')!;
    expect(put.authorization).toContain('Credential=AKIDTEST/');
    expect(put.authorization).toContain('/eu-test-1/s3/aws4_request');
  });

  it('reads objects back as buffers and streams', async () => {
    await s3.put('k/b.webp', Buffer.from('webp-data'), 'image/webp');
    expect(await s3.get('k/b.webp')).toEqual(Buffer.from('webp-data'));
    const stream = await s3.stream('k/b.webp');
    expect(await readAll(stream!)).toEqual(Buffer.from('webp-data'));
  });

  it('maps NoSuchKey to null and reports existence via HEAD', async () => {
    expect(await s3.get('k/missing.png')).toBeNull();
    expect(await s3.stream('k/missing.png')).toBeNull();
    expect(await s3.exists('k/missing.png')).toBe(false);
    await s3.put('k/present.png', Buffer.from('x'), 'image/png');
    expect(await s3.exists('k/present.png')).toBe(true);
    expect(fake.requests.filter((r) => r.method === 'HEAD').map((r) => r.url)).toEqual(['/shots/k/missing.png', '/shots/k/present.png']);
  });

  it('propagates errors other than NoSuchKey on reads, but exists() reports false', async () => {
    await expect(s3.get('k/forbidden.png')).rejects.toMatchObject({ name: 'AccessDenied' });
    await expect(s3.stream('k/forbidden.png')).rejects.toMatchObject({ name: 'AccessDenied' });
    expect(await s3.exists('k/forbidden.png')).toBe(false);
  });

  it('deletes objects', async () => {
    await s3.put('k/del.png', Buffer.from('x'), 'image/png');
    await s3.delete('k/del.png');
    expect(fake.objects.has('/shots/k/del.png')).toBe(false);
    expect(await s3.exists('k/del.png')).toBe(false);
  });

  it('refuses unsafe keys before sending any request', async () => {
    for (const key of ['../escape.png', 'a//b.png', '/abs.png']) {
      await expect(s3.put(key, Buffer.from('x'), 'image/png')).rejects.toThrow('Invalid storage key');
      await expect(s3.get(key)).rejects.toThrow('Invalid storage key');
      await expect(s3.stream(key)).rejects.toThrow('Invalid storage key');
      await expect(s3.delete(key)).rejects.toThrow('Invalid storage key');
      await expect(s3.exists(key)).rejects.toThrow('Invalid storage key');
    }
    expect(fake.requests).toHaveLength(0);
  });
});

describe('getStorage', () => {
  let root: string;
  beforeEach(async () => {
    setStorageForTests(null);
    root = await mkdtemp(path.join(os.tmpdir(), 'ijb-getstorage-'));
  });
  afterEach(async () => {
    setStorageForTests(null);
    await rm(root, { recursive: true, force: true });
  });

  it('defaults to the local disk driver rooted at STORAGE_LOCAL_DIR and caches the adapter', async () => {
    const store = getStorage({ STORAGE_LOCAL_DIR: root });
    expect(store).toBeInstanceOf(LocalDiskAdapter);
    await store.put('changelog/x.png', Buffer.from('local'), 'image/png');
    expect(await readFile(path.join(root, 'changelog', 'x.png'), 'utf8')).toBe('local');
    // Cached: a later call ignores a different environment.
    expect(getStorage({ STORAGE_DRIVER: 's3' })).toBe(store);
  });

  it('uses ./storage when no local directory is configured', () => {
    const store = getStorage({ STORAGE_DRIVER: 'local' });
    expect(store).toBeInstanceOf(LocalDiskAdapter);
    expect((store as unknown as { root: string }).root).toBe(path.resolve('./storage'));
  });

  it('names each missing S3 setting and caches nothing on failure', () => {
    expect(() => getStorage({ STORAGE_DRIVER: 's3' })).toThrow('S3_BUCKET is required when STORAGE_DRIVER=s3');
    expect(() => getStorage({ STORAGE_DRIVER: 's3', S3_BUCKET: 'b' })).toThrow('S3_ACCESS_KEY_ID is required when STORAGE_DRIVER=s3');
    expect(() => getStorage({ STORAGE_DRIVER: 's3', S3_BUCKET: 'b', S3_ACCESS_KEY_ID: 'id' })).toThrow(
      'S3_SECRET_ACCESS_KEY is required when STORAGE_DRIVER=s3',
    );
    expect(getStorage({ STORAGE_LOCAL_DIR: root })).toBeInstanceOf(LocalDiskAdapter);
  });

  it('builds an S3 adapter from the environment, defaulting the region to "auto"', async () => {
    const fake = await startFakeS3();
    try {
      const store = getStorage({ STORAGE_DRIVER: 's3', S3_ENDPOINT: fake.endpoint, S3_BUCKET: 'media', S3_ACCESS_KEY_ID: 'ENVKEY', S3_SECRET_ACCESS_KEY: 's' });
      expect(store).toBeInstanceOf(S3Adapter);
      await store.put('changelog/env.png', Buffer.from('via-env'), 'image/png');
      expect(fake.objects.get('/media/changelog/env.png')?.body.toString()).toBe('via-env');
      expect(fake.requests[0]!.authorization).toContain('Credential=ENVKEY/');
      expect(fake.requests[0]!.authorization).toContain('/auto/s3/aws4_request');
    } finally {
      await new Promise<void>((resolve) => fake.server.close(() => resolve()));
    }
  });

  it('setStorageForTests replaces the cached adapter', () => {
    const custom = new LocalDiskAdapter(root);
    setStorageForTests(custom);
    expect(getStorage({ STORAGE_DRIVER: 's3' })).toBe(custom);
  });
});
