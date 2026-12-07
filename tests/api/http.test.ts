/**
 * HTTP-level tests of the NestJS API: the real application (guards, filters, controllers)
 * against an in-memory MongoDB. These check what a browser or another client actually sees.
 */
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ChangelogEntry, User } from '@ijb/api/database';
import { DEADLINE_CLOSED_MESSAGE, DUPLICATE_APPLICATION_MESSAGE } from '@ijb/api/domain';
import { LocalDiskAdapter, setStorageForTests } from '@ijb/api/storage';
import { createApp } from '../../api/src/app';
import { loadEnv } from '../../api/src/config/env';
import { SESSION_COOKIE, signSession } from '../../api/src/http/session';
import { insertInternship, world } from '../support/fixtures';

let app: INestApplication;
let http: ReturnType<typeof request>;
const CSRF = { 'X-IJB-CSRF': '1' };

beforeAll(async () => {
  process.env.AUTH_SECRET = 'http-test-secret-0123456789-0123456789-abcdef';
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
  process.env.WEB_URL = 'http://localhost:3000';
  process.env.AUTH_GOOGLE_ID = '';
  process.env.AUTH_GOOGLE_SECRET = '';
  loadEnv();
  setStorageForTests(new LocalDiskAdapter(mkdtempSync(path.join(os.tmpdir(), 'ijb-http-'))));
  app = await createApp({ logger: false });
  await app.init();
  http = request(app.getHttpServer());
});

afterAll(async () => {
  setStorageForTests(null);
  await app?.close();
});

type U = { _id: { toHexString(): string }; sessionVersion?: number | null };
const cookieFor = async (u: U) => `${SESSION_COOKIE}=${await signSession(u._id.toHexString(), u.sessionVersion ?? 1)}`;

describe('public and anonymous access', () => {
  it('reports health', async () => {
    const r = await http.get('/api/health');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('answers 401 with the error envelope when a protected route is called anonymously', async () => {
    const r = await http.get('/api/owner/overview');
    expect(r.status).toBe(401);
    expect(r.body.error).toMatchObject({ code: 'UNAUTHENTICATED' });
    expect(r.body.error.requestId).toBeTruthy();
  });

  it('never returns a pending posting publicly', async () => {
    const w = await world();
    const pending = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING' });
    expect((await http.get(`/api/internships/${pending.id}`)).status).toBe(404);
    const approved = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    expect((await http.get(`/api/internships/${approved.id}`)).status).toBe(200);
  });
});

describe('roles, scoping and session handling', () => {
  it('rejects the wrong role with 403', async () => {
    const w = await world();
    const r = await http.get('/api/owner/overview').set('Cookie', await cookieFor(w.student));
    expect(r.status).toBe(403);
    expect((await http.get('/api/owner/overview').set('Cookie', await cookieFor(w.owner))).status).toBe(200);
  });

  it("hides another company's applicant (IDOR) as 404", async () => {
    const w = await world();
    const other = await world();
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    const applied = await http
      .post('/api/applications')
      .set('Cookie', await cookieFor(w.student))
      .set(CSRF)
      .send({ internshipId: posting.id, cvUrl: 'https://example.com/cv.pdf' });
    expect(applied.status).toBe(201);
    const ownView = await http.get(`/api/recruiter/applications/${applied.body.id}`).set('Cookie', await cookieFor(w.recruiter));
    expect(ownView.status).toBe(200);
    const foreign = await http.get(`/api/recruiter/applications/${applied.body.id}`).set('Cookie', await cookieFor(other.recruiter));
    expect(foreign.status).toBe(404);
    const otherStudent = await http.get(`/api/me/applications/${applied.body.id}`).set('Cookie', await cookieFor(other.student));
    expect(otherStudent.status).toBe(404);
  });

  it('drops a session whose version was bumped, and clears the cookie', async () => {
    const w = await world();
    const cookie = await cookieFor(w.student);
    expect((await http.get('/api/me').set('Cookie', cookie)).body.actor?.id).toBe(w.student.id);
    await User.updateOne({ _id: w.student._id }, { $inc: { sessionVersion: 1 } });
    const r = await http.get('/api/me').set('Cookie', cookie);
    expect(r.body.actor).toBeNull();
    expect(String(r.headers['set-cookie'])).toContain(`${SESSION_COOKIE}=;`);
  });

  it('treats a suspended user as signed out', async () => {
    const w = await world();
    await User.updateOne({ _id: w.student._id }, { $set: { status: 'SUSPENDED' } });
    expect((await http.get('/api/me').set('Cookie', await cookieFor(w.student))).body.actor).toBeNull();
  });

  it('ignores a tampered session cookie', async () => {
    const w = await world();
    const cookie = (await cookieFor(w.owner)).slice(0, -3) + 'abc';
    expect((await http.get('/api/owner/overview').set('Cookie', cookie)).status).toBe(401);
  });
});

describe('cross-site request protection', () => {
  it('requires the verification header on writes', async () => {
    const w = await world();
    const r = await http.put('/api/owner/settings').set('Cookie', await cookieFor(w.owner)).send({});
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe('CSRF');
  });

  it('blocks a foreign Origin even with the header', async () => {
    const w = await world();
    const r = await http.put('/api/owner/settings').set('Cookie', await cookieFor(w.owner)).set(CSRF).set('Origin', 'https://evil.example').send({});
    expect(r.status).toBe(403);
  });
});

describe('validation and business rules over HTTP', () => {
  it('returns field errors for an invalid posting', async () => {
    const w = await world();
    const r = await http.post('/api/recruiter/internships').set('Cookie', await cookieFor(w.recruiter)).set(CSRF).send({ title: 'x' });
    expect(r.status).toBe(400);
    expect(r.body.error.code).toBe('VALIDATION');
    expect(r.body.error.fieldErrors.title).toBeDefined();
  });

  it('answers 409 to a duplicate application', async () => {
    const w = await world();
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    const send = async () =>
      http.post('/api/applications').set('Cookie', await cookieFor(w.student)).set(CSRF).send({ internshipId: posting.id, cvUrl: 'https://example.com/cv.pdf' });
    expect((await send()).status).toBe(201);
    const dup = await send();
    expect(dup.status).toBe(409);
    expect(dup.body.error.message).toBe(DUPLICATE_APPLICATION_MESSAGE);
  });

  it('refuses applications after the deadline', async () => {
    const w = await world();
    const closed = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: '2020-01-01' });
    const r = await http.post('/api/applications').set('Cookie', await cookieFor(w.student)).set(CSRF).send({ internshipId: closed.id, cvUrl: 'https://example.com/cv.pdf' });
    expect(r.status).toBe(400);
    expect(r.body.error.message).toBe(DEADLINE_CLOSED_MESSAGE);
  });

  it('exports applicants as CSV with formula injection neutralised', async () => {
    const w = await world();
    await User.updateOne({ _id: w.student._id }, { $set: { name: '=HYPERLINK("http://evil")' } });
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id });
    await http.post('/api/applications').set('Cookie', await cookieFor(w.student)).set(CSRF).send({ internshipId: posting.id, cvUrl: 'https://example.com/cv.pdf' });
    const r = await http.get('/api/recruiter/applications?format=csv').set('Cookie', await cookieFor(w.recruiter));
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.text).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});

describe('sign-in endpoints', () => {
  it('signs in with an @ijb.test address in test mode and sets an httpOnly cookie', async () => {
    const r = await http.post('/api/auth/test-login').set(CSRF).send({ email: 'someone@ijb.test' });
    expect(r.status).toBe(200);
    const cookie = String(r.headers['set-cookie']);
    expect(cookie).toContain(`${SESSION_COOKIE}=`);
    expect(cookie.toLowerCase()).toContain('httponly');
    expect(cookie.toLowerCase()).toContain('samesite=lax');
  });

  it('rejects other domains on test sign-in', async () => {
    const r = await http.post('/api/auth/test-login').set(CSRF).send({ email: 'someone@gmail.com' });
    expect(r.status).toBe(400);
  });

  it('does not offer test sign-in in production', async () => {
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    try {
      const r = await http.post('/api/auth/test-login').set(CSRF).send({ email: 'someone@ijb.test' });
      expect(r.status).toBe(404);
      expect((await http.get('/api/auth/providers')).body.testLogin).toBe(false);
    } finally {
      process.env.NODE_ENV = previous;
    }
  });

  it('rejects a Google callback that has no matching sign-in transaction', async () => {
    const r = await http.get('/api/auth/callback/google?code=abc&state=forged');
    expect(r.status).toBe(303);
    expect(r.headers.location).toBe('/login?error=OAuthCallbackError');
    expect(String(r.headers['set-cookie'] ?? '')).not.toContain(`${SESSION_COOKIE}=ey`);
  });
});

describe('development journey media', () => {
  it('serves an uploaded screenshot only while its chapter is published', async () => {
    const { getStorage } = await import('@ijb/api/storage');
    const key = 'changelog/test-entry/shot.png';
    await getStorage().put(key, Buffer.from([0x89, 0x50, 0x4e, 0x47]), 'image/png');
    const entry = await ChangelogEntry.create({
      slug: 'test-entry',
      chapter: 99,
      title: 'Test entry',
      date: '2026-12-07',
      sprint: 3,
      category: 'feature',
      summary: 'A draft chapter used by the media visibility test.',
      publishState: 'draft',
      images: [{ key, origin: 'storage', type: 'after', width: 10, height: 10, mime: 'image/png', size: 4 }],
    });
    expect((await http.get(`/api/journey/media/${key}`)).status).toBe(404);
    await ChangelogEntry.updateOne({ _id: entry._id }, { $set: { publishState: 'published' } });
    const r = await http.get(`/api/journey/media/${key}`);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toBe('image/png');
  });
});
