import { createReadStream } from 'node:fs';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import type { S3Client } from '@aws-sdk/client-s3';

/**
 * Binary storage for changelog screenshots. MongoDB stores only metadata and the key.
 *  - LocalDiskAdapter: development and Docker (a persistent volume mounted at STORAGE_LOCAL_DIR).
 *  - S3Adapter: any S3-compatible service (AWS S3, Cloudflare R2, MinIO).
 */
export interface StorageAdapter {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  stream(key: string): Promise<Readable | null>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

const KEY_RE = /^[a-z0-9][a-z0-9/_.-]{0,250}$/;

/** Keys are generated server-side; this guard also blocks path traversal. */
export function assertSafeKey(key: string): void {
  if (!KEY_RE.test(key) || key.includes('..') || key.includes('//')) {
    throw new Error('Invalid storage key');
  }
}

export class LocalDiskAdapter implements StorageAdapter {
  private readonly root: string;

  constructor(root: string) {
    this.root = path.resolve(root);
  }

  private resolve(key: string): string {
    assertSafeKey(key);
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) throw new Error('Invalid storage key');
    return full;
  }

  async put(key: string, body: Buffer): Promise<void> {
    const full = this.resolve(key);
    await mkdir(path.dirname(full), { recursive: true });
    await writeFile(full, body);
  }

  async get(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.resolve(key));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  async stream(key: string): Promise<Readable | null> {
    return (await this.exists(key)) ? createReadStream(this.resolve(key)) : null;
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolve(key), { force: true });
  }

  async exists(key: string): Promise<boolean> {
    try {
      return (await stat(this.resolve(key))).isFile();
    } catch {
      return false;
    }
  }
}

export interface S3Config {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export class S3Adapter implements StorageAdapter {
  private clientPromise: Promise<S3Client>;

  constructor(private readonly cfg: S3Config) {
    this.clientPromise = import('@aws-sdk/client-s3').then(
      ({ S3Client }) =>
        new S3Client({
          region: cfg.region,
          endpoint: cfg.endpoint || undefined,
          forcePathStyle: Boolean(cfg.endpoint),
          credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
        }),
    );
  }

  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    assertSafeKey(key);
    const { PutObjectCommand } = await import('@aws-sdk/client-s3');
    await (await this.clientPromise).send(
      new PutObjectCommand({ Bucket: this.cfg.bucket, Key: key, Body: body, ContentType: contentType }),
    );
  }

  async stream(key: string): Promise<Readable | null> {
    assertSafeKey(key);
    const { GetObjectCommand } = await import('@aws-sdk/client-s3');
    try {
      const res = await (await this.clientPromise).send(new GetObjectCommand({ Bucket: this.cfg.bucket, Key: key }));
      return res.Body ? (res.Body as Readable) : null;
    } catch (e) {
      if ((e as { name?: string }).name === 'NoSuchKey') return null;
      throw e;
    }
  }

  async get(key: string): Promise<Buffer | null> {
    const s = await this.stream(key);
    if (!s) return null;
    const chunks: Buffer[] = [];
    for await (const c of s) chunks.push(Buffer.from(c as Uint8Array));
    return Buffer.concat(chunks);
  }

  async delete(key: string): Promise<void> {
    assertSafeKey(key);
    const { DeleteObjectCommand } = await import('@aws-sdk/client-s3');
    await (await this.clientPromise).send(new DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: key }));
  }

  async exists(key: string): Promise<boolean> {
    assertSafeKey(key);
    const { HeadObjectCommand } = await import('@aws-sdk/client-s3');
    try {
      await (await this.clientPromise).send(new HeadObjectCommand({ Bucket: this.cfg.bucket, Key: key }));
      return true;
    } catch {
      return false;
    }
  }
}

let cached: StorageAdapter | null = null;

/** Build the adapter from environment variables (STORAGE_DRIVER=local|s3). */
export function getStorage(env: NodeJS.ProcessEnv = process.env): StorageAdapter {
  if (cached) return cached;
  if ((env.STORAGE_DRIVER ?? 'local') === 's3') {
    const required = ['S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const;
    for (const k of required) if (!env[k]) throw new Error(`${k} is required when STORAGE_DRIVER=s3`);
    cached = new S3Adapter({
      endpoint: env.S3_ENDPOINT,
      region: env.S3_REGION || 'auto',
      bucket: env.S3_BUCKET!,
      accessKeyId: env.S3_ACCESS_KEY_ID!,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
    });
  } else {
    cached = new LocalDiskAdapter(env.STORAGE_LOCAL_DIR || './storage');
  }
  return cached;
}

export function setStorageForTests(adapter: StorageAdapter | null): void {
  cached = adapter;
}

export { Readable };
