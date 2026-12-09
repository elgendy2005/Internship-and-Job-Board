import { createSocket, type Socket } from 'node:dgram';
import type { AddressInfo } from 'node:net';
import { ChangelogEntry, connectDb, disconnectDb, isDuplicateKeyError, isObjectId, resolveSrvWithCustomDns, syncIndexes } from '@ijb/api/database';
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('connectDb / disconnectDb', () => {
  it('returns the cached connection while connected, whatever arguments are passed', async () => {
    expect(mongoose.connection.readyState).toBe(1);
    const again = await connectDb('mongodb://never-used.invalid:1', 'other_db');
    expect(again).toBe(mongoose);
    expect(mongoose.connection.name).not.toBe('other_db');
  });

  it('fails clearly without a URI, recovers after a failed attempt, and can reconnect', async () => {
    const uri = process.env.TEST_MONGODB_URI!;
    const dbName = mongoose.connection.name;

    await disconnectDb();
    expect(mongoose.connection.readyState).toBe(0);
    await expect(disconnectDb()).resolves.toBeUndefined(); // idempotent

    await expect(connectDb('', dbName)).rejects.toThrow('MONGODB_URI is not set');
    await expect(connectDb('http://not-a-mongodb-uri', dbName)).rejects.toThrow();

    // The failed promise is not cached: a good URI now connects.
    await expect(connectDb(uri, dbName)).resolves.toBe(mongoose);
    expect(mongoose.connection.readyState).toBe(1);
    expect(mongoose.connection.name).toBe(dbName);
  });
});

describe('syncIndexes', () => {
  it('builds the declared indexes, including the unique changelog slug', async () => {
    await ChangelogEntry.createCollection();
    await ChangelogEntry.collection.dropIndexes();
    expect((await ChangelogEntry.collection.indexes()).map((i) => i.name)).toEqual(['_id_']);
    await syncIndexes();
    const slug = (await ChangelogEntry.collection.indexes()).find((i) => i.name === 'slug_1');
    expect(slug).toMatchObject({ key: { slug: 1 }, unique: true });
  });
});

describe('isDuplicateKeyError', () => {
  it('recognises a real unique-index violation and nothing else', async () => {
    const entry = { slug: 'dup', chapter: 1, title: 'Dup entry', date: '2026-12-01', sprint: 1, category: 'feature', summary: 'A summary text.' };
    await new ChangelogEntry(entry).save();
    const err = await new ChangelogEntry(entry).save().catch((e: unknown) => e);
    expect(isDuplicateKeyError(err)).toBe(true);

    const validationErr = await ChangelogEntry.create({ slug: 'x' }).catch((e: unknown) => e);
    expect(validationErr).toBeInstanceOf(mongoose.Error.ValidationError);
    expect(isDuplicateKeyError(validationErr)).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
    expect(isDuplicateKeyError('E11000')).toBe(false);
    expect(isDuplicateKeyError({ code: 11001 })).toBe(false);
  });
});

describe('isObjectId', () => {
  it('accepts only 24-hex-character strings', () => {
    expect(isObjectId('507f1f77bcf86cd799439011')).toBe(true);
    expect(isObjectId('507F1F77BCF86CD799439011')).toBe(true);
    expect(isObjectId('507f1f77bcf86cd79943901')).toBe(false);
    expect(isObjectId('zzzzzzzzzzzzzzzzzzzzzzzz')).toBe(false);
    expect(isObjectId(new mongoose.Types.ObjectId())).toBe(false);
    expect(isObjectId(42)).toBe(false);
    expect(isObjectId(undefined)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// resolveSrvWithCustomDns against a local, in-process DNS server (no internet).
// ---------------------------------------------------------------------------

type DnsAnswer = { type: 'SRV'; port: number; target: string } | { type: 'TXT'; chunks: string[] };

const TYPE_CODE = { SRV: 33, TXT: 16 } as const;

function encodeName(name: string): Buffer {
  const parts = name.split('.').filter(Boolean).map((label) => Buffer.concat([Buffer.from([label.length]), Buffer.from(label, 'ascii')]));
  return Buffer.concat([...parts, Buffer.from([0])]);
}

function u16(n: number): Buffer {
  const b = Buffer.alloc(2);
  b.writeUInt16BE(n);
  return b;
}

function rdataOf(a: DnsAnswer): Buffer {
  if (a.type === 'SRV') return Buffer.concat([u16(0), u16(5), u16(a.port), encodeName(a.target)]);
  return Buffer.concat(a.chunks.map((c) => Buffer.concat([Buffer.from([c.length]), Buffer.from(c, 'ascii')])));
}

/** Minimal authoritative responder: answers SRV/TXT from `zone`, NOERROR with no answers otherwise. */
function respond(msg: Buffer, zone: Map<string, DnsAnswer[]>): Buffer {
  let off = 12;
  const labels: string[] = [];
  while (msg[off]! !== 0) {
    const len = msg[off]!;
    labels.push(msg.subarray(off + 1, off + 1 + len).toString('ascii'));
    off += len + 1;
  }
  off += 1;
  const qtype = msg.readUInt16BE(off);
  const question = msg.subarray(12, off + 4);
  const name = labels.join('.').toLowerCase();
  const answers = (zone.get(name) ?? []).filter((a) => TYPE_CODE[a.type] === qtype);
  const header = Buffer.concat([msg.subarray(0, 2), u16(0x8180), u16(1), u16(answers.length), u16(0), u16(0)]);
  const records = answers.map((a) => {
    const rdata = rdataOf(a);
    return Buffer.concat([u16(0xc00c), u16(qtype), u16(1), Buffer.from([0, 0, 0, 60]), u16(rdata.length), rdata]);
  });
  return Buffer.concat([header, question, ...records]);
}

describe('resolveSrvWithCustomDns with custom DNS servers', () => {
  const zone = new Map<string, DnsAnswer[]>();
  let socket: Socket;
  let server: string;

  beforeAll(async () => {
    socket = createSocket('udp4');
    socket.on('message', (msg, rinfo) => socket.send(respond(msg, zone), rinfo.port, rinfo.address));
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', resolve));
    server = `127.0.0.1:${(socket.address() as AddressInfo).port}`;

    zone.set('_mongodb._tcp.cluster0.example.net', [
      { type: 'SRV', port: 27017, target: 'Shard-00.cluster0.EXAMPLE.net' },
      { type: 'SRV', port: 27018, target: 'shard-01.cluster0.example.net' },
    ]);
    zone.set('cluster0.example.net', [
      { type: 'TXT', chunks: ['authSource=admin&', 'replicaSet=atlas-rs0'] },
      { type: 'TXT', chunks: ['loadBalanced=false&w=0'] },
    ]);
    zone.set('_mongodb._tcp.notxt.example.net', [{ type: 'SRV', port: 27017, target: 'node.notxt.example.net' }]);
    zone.set('_mongodb._tcp.evil.example.net', [{ type: 'SRV', port: 27017, target: 'attacker.other.org' }]);
  });
  afterAll(() => {
    socket.close();
  });

  it('expands an SRV URI into a seedlist, keeping credentials, path and only allowed TXT options', async () => {
    const out = await resolveSrvWithCustomDns('mongodb+srv://user:p%40ss@cluster0.example.net/ijb?retryWrites=true&authSource=other', ` ${server} , `);
    // Multi-host seedlists are not WHATWG URLs, so split the string by hand.
    const [base, query = ''] = out.split('?');
    expect(base).toBe('mongodb://user:p%40ss@shard-00.cluster0.example.net:27017,shard-01.cluster0.example.net:27018/ijb');
    const params = new URLSearchParams(query);
    expect(Object.fromEntries(params)).toEqual({
      authSource: 'other', // the URI wins over the TXT record
      replicaSet: 'atlas-rs0',
      loadBalanced: 'false',
      retryWrites: 'true',
      tls: 'true',
    });
    expect(params.has('w')).toBe(false); // not a seedlist option
  });

  it('works without TXT records, credentials or a path, and defaults tls=true', async () => {
    await expect(resolveSrvWithCustomDns('mongodb+srv://notxt.example.net', server)).resolves.toBe('mongodb://node.notxt.example.net:27017/?tls=true');
  });

  it('respects an explicit ssl/tls setting in the URI', async () => {
    const out = await resolveSrvWithCustomDns('mongodb+srv://notxt.example.net/?ssl=false', server);
    expect(out).toBe('mongodb://node.notxt.example.net:27017/?ssl=false');
    const tls = await resolveSrvWithCustomDns('mongodb+srv://notxt.example.net/?tls=false', server);
    expect(tls).toBe('mongodb://node.notxt.example.net:27017/?tls=false');
  });

  it('refuses SRV targets outside the cluster domain', async () => {
    await expect(resolveSrvWithCustomDns('mongodb+srv://evil.example.net/', server)).rejects.toThrow('SRV record points outside the cluster domain.');
  });

  it('propagates a failed SRV lookup', async () => {
    await expect(resolveSrvWithCustomDns('mongodb+srv://unknown.example.net/', server)).rejects.toMatchObject({ code: expect.any(String) });
  });
});
