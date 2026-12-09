/**
 * HTTP tests of the sign-in, public/student, career office review and recruiter routes,
 * plus the session and request-protection layer they share. The Google OAuth callback cannot
 * reach Google here, so only its refusal paths (no transaction, forged transaction, error
 * parameter, Google not configured) are exercised; none of them touches the network.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { SignJWT } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Application, CareerOffice, Company, Internship, SavedInternship, User } from '@ijb/api/database';
import { LocalDiskAdapter, setStorageForTests } from '@ijb/api/storage';
import { createApp } from '../../api/src/app';
import { loadEnv } from '../../api/src/config/env';
import { OAUTH_COOKIE, SESSION_COOKIE, sealOAuthTransaction, signSession } from '../../api/src/http/session';
import { createCompany, insertInternship, postingInput, world } from '../support/fixtures';

const AUTH_SECRET = 'routes-test-secret-0123456789-0123456789-abcdef';
let app: INestApplication;
let http: ReturnType<typeof request>;
const CSRF = { 'X-IJB-CSRF': '1' };

beforeAll(async () => {
  process.env.AUTH_SECRET = AUTH_SECRET;
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
  process.env.WEB_URL = 'http://localhost:3000';
  // "Configured" Google credentials, so the callback reaches its state and error checks.
  // No test below lets the code go as far as contacting Google.
  process.env.AUTH_GOOGLE_ID = 'routes-test-client.apps.googleusercontent.com';
  process.env.AUTH_GOOGLE_SECRET = 'routes-test-google-secret';
  loadEnv();
  setStorageForTests(new LocalDiskAdapter(mkdtempSync(path.join(os.tmpdir(), 'ijb-routes-'))));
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

async function as(u: U) {
  const cookie = await cookieFor(u);
  return {
    get: (p: string) => http.get(p).set('Cookie', cookie),
    post: (p: string) => http.post(p).set('Cookie', cookie).set(CSRF),
    put: (p: string) => http.put(p).set('Cookie', cookie).set(CSRF),
    patch: (p: string) => http.patch(p).set('Cookie', cookie).set(CSRF),
    del: (p: string) => http.delete(p).set('Cookie', cookie).set(CSRF),
  };
}

/** A deadline comfortably in the future, whatever day the suite runs. */
const FUTURE = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);
const MISSING_ID = '0123456789abcdef01234567';
const setCookies = (r: { headers: Record<string, unknown> }) => String(r.headers['set-cookie'] ?? '');

// ---------------------------------------------------------------------------------------------
// Auth controller and session handling
// ---------------------------------------------------------------------------------------------

describe('auth: me, providers and sign-out', () => {
  it('returns null for anonymous callers and the fresh actor for a signed-in user', async () => {
    const w = await world();
    expect((await http.get('/api/me')).body).toEqual({ actor: null });
    const r = await (await as(w.recruiter)).get('/api/me');
    expect(r.body.actor).toEqual({
      id: w.recruiter.id,
      email: w.recruiter.email,
      name: w.recruiter.name,
      role: 'RECRUITER',
      status: 'ACTIVE',
      companyId: w.company.id,
      careerOfficeId: null,
    });
  });

  it('lists the available sign-in methods', async () => {
    const r = await http.get('/api/auth/providers');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ google: true, testLogin: true });
  });

  it('clears the session cookie on sign-out', async () => {
    const w = await world();
    const r = await (await as(w.student)).post('/api/auth/signout');
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
    expect(setCookies(r)).toContain(`${SESSION_COOKIE}=;`);
  });
});

describe('auth: Google sign-in refusal paths (no network)', () => {
  const tx = { verifier: 'v'.repeat(43), state: 'expected-state', nonce: 'expected-nonce', callbackPath: '/dashboard' };

  it('redirects to a configuration error when Google is not configured', async () => {
    loadEnv({ ...process.env, AUTH_GOOGLE_ID: '', AUTH_GOOGLE_SECRET: '' });
    try {
      expect((await http.get('/api/auth/providers')).body.google).toBe(false);
      const r = await http.get('/api/auth/signin/google?callbackUrl=/dashboard');
      expect(r.status).toBe(303);
      expect(r.headers.location).toBe('/login?error=Configuration');
      // Even a valid transaction is refused while Google is unconfigured.
      const cb = await http.get('/api/auth/callback/google?code=x&state=expected-state').set('Cookie', `${OAUTH_COOKIE}=${await sealOAuthTransaction(tx)}`);
      expect(cb.headers.location).toBe('/login?error=OAuthCallbackError');
    } finally {
      loadEnv();
    }
  });

  it('refuses a callback without a sign-in transaction and clears the transaction cookie', async () => {
    const r = await http.get('/api/auth/callback/google?code=abc&state=expected-state');
    expect(r.status).toBe(303);
    expect(r.headers.location).toBe('/login?error=OAuthCallbackError');
    expect(setCookies(r)).toContain(`${OAUTH_COOKIE}=;`);
    expect(setCookies(r)).not.toContain(`${SESSION_COOKIE}=`);
  });

  it('refuses a forged or oversized transaction cookie', async () => {
    const sealed = await sealOAuthTransaction(tx);
    for (const forged of [`${sealed.slice(0, -4)}AAAA`, 'not-a-jwe', 'x'.repeat(5000)]) {
      const r = await http.get('/api/auth/callback/google?code=abc&state=expected-state').set('Cookie', `${OAUTH_COOKIE}=${forged}`);
      expect(r.status).toBe(303);
      expect(r.headers.location).toBe('/login?error=OAuthCallbackError');
    }
  });

  it('refuses a callback that carries an error from Google', async () => {
    const r = await http
      .get('/api/auth/callback/google?error=access_denied&state=expected-state')
      .set('Cookie', `${OAUTH_COOKIE}=${await sealOAuthTransaction(tx)}`);
    expect(r.status).toBe(303);
    expect(r.headers.location).toBe('/login?error=OAuthCallbackError');
    expect(setCookies(r)).not.toContain(`${SESSION_COOKIE}=`);
  });
});

describe('auth: test sign-in', () => {
  it('creates a student on first sign-in, and the issued cookie works', async () => {
    const r = await http.post('/api/auth/test-login').set(CSRF).send({ email: 'New.Student@IJB.test', name: 'New Student' });
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true });
    const user = await User.findOne({ email: 'new.student@ijb.test' }).lean();
    expect(user).toMatchObject({ role: 'STUDENT', name: 'New Student' });
    const cookie = setCookies(r).match(new RegExp(`${SESSION_COOKIE}=[^;]+`))![0];
    const me = await http.get('/api/me').set('Cookie', cookie);
    expect(me.body.actor).toMatchObject({ email: 'new.student@ijb.test', role: 'STUDENT' });
  });

  it('keeps the stored name when none is sent', async () => {
    await http.post('/api/auth/test-login').set(CSRF).send({ email: 'keeper@ijb.test', name: 'Original Name' });
    expect((await http.post('/api/auth/test-login').set(CSRF).send({ email: 'keeper@ijb.test' })).status).toBe(200);
    expect((await User.findOne({ email: 'keeper@ijb.test' }).lean())?.name).toBe('Original Name');
  });

  it('rejects malformed bodies and suspended accounts', async () => {
    const malformed = await http.post('/api/auth/test-login').set(CSRF).send({ email: 42 });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.fieldErrors.email).toEqual(['Use an @ijb.test address.']);

    expect((await http.post('/api/auth/test-login').set(CSRF).send({ email: 'banned@ijb.test' })).status).toBe(200);
    await User.updateOne({ email: 'banned@ijb.test' }, { $set: { status: 'SUSPENDED' } });
    const suspended = await http.post('/api/auth/test-login').set(CSRF).send({ email: 'banned@ijb.test' });
    expect(suspended.status).toBe(400);
    expect(suspended.body.error).toMatchObject({ code: 'VALIDATION', message: 'Test sign-in was rejected.', fieldErrors: { email: ['SUSPENDED'] } });
    expect(setCookies(suspended)).not.toContain(`${SESSION_COOKIE}=ey`);
  });

  it('rate limits repeated sign-ins for one identity', async () => {
    // The sign-in limiter uses fixed 300 s windows: do not start right before a boundary.
    const intoWindow = Date.now() % 300_000;
    if (intoWindow > 290_000) await new Promise((resolve) => setTimeout(resolve, 300_000 - intoWindow + 100));
    for (let i = 0; i < 20; i++) {
      expect((await http.post('/api/auth/test-login').set(CSRF).send({ email: 'busy@ijb.test' })).status).toBe(200);
    }
    const limited = await http.post('/api/auth/test-login').set(CSRF).send({ email: 'busy@ijb.test' });
    expect(limited.status).toBe(400);
    expect(limited.body.error.fieldErrors.email).toEqual(['RateLimited']);
  });
});

describe('session cookie and request protection', () => {
  const sessionKey = () => createHash('sha256').update(`session:${AUTH_SECRET}`).digest();
  const token = (claims: Record<string, unknown>, iat: number) =>
    new SignJWT(claims).setProtectedHeader({ alg: 'HS256' }).setIssuer('ijb-api').setAudience('session').setIssuedAt(iat).setExpirationTime(iat + 7 * 86_400).sign(sessionKey());

  it('re-issues the cookie for an active session older than a day', async () => {
    const w = await world();
    const twoDaysAgo = Math.floor(Date.now() / 1000) - 2 * 86_400;
    const old = await token({ uid: w.student.id, sv: 1 }, twoDaysAgo);
    const r = await http.get('/api/me').set('Cookie', `${SESSION_COOKIE}=${old}`);
    expect(r.body.actor.id).toBe(w.student.id);
    const fresh = setCookies(r).match(new RegExp(`${SESSION_COOKIE}=([^;]+)`))?.[1];
    expect(fresh).toBeTruthy();
    expect(fresh).not.toBe(old);
    // A recent session is not re-issued.
    expect(setCookies(await (await as(w.student)).get('/api/me'))).toBe('');
  });

  it('drops sessions with malformed claims, unknown users or oversized tokens', async () => {
    const w = await world();
    const now = Math.floor(Date.now() / 1000);
    const bad = [
      await token({ uid: 123, sv: 1 }, now),
      await token({ uid: w.student.id }, now),
      await token({ uid: MISSING_ID, sv: 1 }, now),
      'e'.repeat(3000),
    ];
    for (const t of bad) {
      const r = await http.get('/api/me').set('Cookie', `${SESSION_COOKIE}=${t}`);
      expect(r.body.actor).toBeNull();
      expect(setCookies(r)).toContain(`${SESSION_COOKIE}=;`);
    }
  });

  it('accepts writes from the web and journey origins only', async () => {
    const w = await world();
    const student = await as(w.student);
    expect((await student.post('/api/auth/signout').set('Origin', 'http://localhost:3000')).status).toBe(200);
    expect((await student.post('/api/auth/signout').set('Origin', 'http://localhost:3001')).status).toBe(200);
    const blocked = await student.post('/api/auth/signout').set('Origin', 'http://localhost:3002');
    expect(blocked.status).toBe(403);
    expect(blocked.body.error).toMatchObject({ code: 'CSRF', message: 'Cross-site request blocked.' });
  });

  it('answers unknown routes and malformed JSON with the error envelope', async () => {
    const missing = await http.get('/api/no-such-route');
    expect(missing.status).toBe(404);
    expect(missing.body.error).toMatchObject({ code: 'NOT_FOUND', message: 'Not found.' });
    const badJson = await http.post('/api/auth/test-login').set(CSRF).set('Content-Type', 'application/json').send('{"email":');
    expect(badJson.status).toBe(400);
    expect(badJson.body.error.code).toBe('HTTP_400');
  });
});

// ---------------------------------------------------------------------------------------------
// Public discovery and the signed-in user's own data
// ---------------------------------------------------------------------------------------------

describe('public discovery', () => {
  it('searches approved postings with filters and sorting', async () => {
    const w = await world();
    const base = { companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: FUTURE };
    await insertInternship({ ...base, title: 'Backend Intern', skills: ['Node.js'], location: 'Cairo', type: 'SUMMER' });
    await insertInternship({ ...base, title: 'Analytics Intern', skills: ['SQL'], location: 'Alexandria', type: 'PART_TIME' });
    await insertInternship({ ...base, title: 'Hidden Pending Intern', status: 'PENDING' });
    const all = await http.get('/api/internships?sort=title');
    expect(all.status).toBe(200);
    expect(all.body.items.map((i: { title: string }) => i.title)).toEqual(['Analytics Intern', 'Backend Intern']);
    expect(all.body.params.sort).toBe('title');
    const byLocation = await http.get('/api/internships?location=Alexandria');
    expect(byLocation.body.items.map((i: { title: string }) => i.title)).toEqual(['Analytics Intern']);
    const byCompany = await http.get(`/api/internships?company=${w.company.id}&q=Backend`);
    expect(byCompany.body.total).toBe(1);
  });

  it('lists featured postings within the limit and hides non-public ones', async () => {
    const w = await world();
    const base = { companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: FUTURE };
    for (let i = 0; i < 3; i++) await insertInternship({ ...base, title: `Featured ${i}` });
    const closed = await insertInternship({ ...base, title: 'Past deadline', deadlineDate: '2020-01-01' });
    expect((await http.get('/api/internships/featured?limit=2')).body).toHaveLength(2);
    const all = await http.get('/api/internships/featured?limit=999');
    expect(all.body.map((i: { id: string }) => i.id)).not.toContain(closed.id);
    expect(all.body).toHaveLength(3);
    expect((await http.get('/api/internships/not-an-id')).status).toBe(404);
  });

  it('reports live public statistics and active option lists', async () => {
    const w = await world();
    const inactive = await createCompany('Dormant Co', 'INACTIVE');
    await CareerOffice.create({ name: 'Closed Office', university: 'Old University', contactEmail: 'closed@uni.test', createdBy: w.owner._id, status: 'INACTIVE' });
    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: FUTURE });
    const stats = await http.get('/api/stats/public');
    expect(stats.status).toBe(200);
    expect(stats.body).toMatchObject({ openInternships: 1, companies: 1, careerOffices: 1, applications: 0 });
    const companies = await http.get('/api/companies/active');
    expect(companies.body).toEqual([{ id: w.company.id, name: w.company.name }]);
    expect(companies.body.map((c: { id: string }) => c.id)).not.toContain(inactive.id);
    const offices = await http.get('/api/career-offices/active');
    expect(offices.body).toEqual([{ id: w.office.id, name: w.office.name, university: 'Example University' }]);
  });
});

describe('student self-service', () => {
  it('applies, saves and reports viewer state, stats and activity', async () => {
    const w = await world();
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: FUTURE });
    const student = await as(w.student);

    expect((await http.get(`/api/internships/${posting.id}/viewer`)).body).toEqual({ application: null, saved: false });

    const applied = await student.post('/api/applications').send({ internshipId: posting.id, cvUrl: 'https://example.com/cv.pdf' });
    expect(applied.status).toBe(201);
    const saved = await student.put(`/api/me/saved/${posting.id}`);
    expect(saved.status).toBe(204);
    expect(await SavedInternship.countDocuments({ studentId: w.student._id })).toBe(1);

    const viewer = await student.get(`/api/internships/${posting.id}/viewer`);
    expect(viewer.body).toEqual({ application: { id: applied.body.id, status: 'APPLIED' }, saved: true });
    const states = await student.get(`/api/me/internship-states?ids=${posting.id}, ${MISSING_ID},bogus`);
    expect(states.body).toEqual({
      [posting.id]: { application: { id: applied.body.id, status: 'APPLIED' }, saved: true },
      [MISSING_ID]: { application: null, saved: false },
    });
    expect((await http.get(`/api/me/internship-states?ids=${posting.id}`)).body).toEqual({});

    const stats = await student.get('/api/me/stats');
    expect(stats.body).toMatchObject({ counts: { APPLIED: 1 }, saved: 1 });
    const list = await student.get('/api/me/applications?status=APPLIED&page=1');
    expect(list.body.items.map((a: { id: string }) => a.id)).toEqual([applied.body.id]);
    expect(list.body.counts.APPLIED).toBe(1);
    expect((await student.get('/api/me/applications?status=OFFER')).body.items).toHaveLength(0);
    const one = await student.get(`/api/me/applications/${applied.body.id}`);
    expect(one.body).toMatchObject({ id: applied.body.id, internship: { id: posting.id } });
    const savedList = await student.get('/api/me/saved?page=1');
    expect(savedList.body.items.map((i: { id: string }) => i.id)).toEqual([posting.id]);
    const activity = await student.get('/api/me/activity');
    expect(activity.status).toBe(200);
    expect(activity.body.some((a: { kind: string }) => a.kind === 'application')).toBe(true);

    expect((await student.del(`/api/me/saved/${posting.id}`)).status).toBe(204);
    expect(await SavedInternship.countDocuments({ studentId: w.student._id })).toBe(0);
  });

  it('cannot save a posting that is not public', async () => {
    const w = await world();
    const pending = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING', deadlineDate: FUTURE });
    expect((await (await as(w.student)).put(`/api/me/saved/${pending.id}`)).status).toBe(404);
    expect(await SavedInternship.countDocuments()).toBe(0);
  });

  it('reads and updates the own profile but never the role', async () => {
    const w = await world();
    const student = await as(w.student);
    expect((await http.get('/api/me/profile')).status).toBe(401);
    const profile = await student.get('/api/me/profile');
    expect(profile.body).toMatchObject({ id: w.student.id, email: w.student.email, headline: null, defaultCvUrl: null });

    const updated = await student.patch('/api/me/profile').send({ name: 'Renamed Student', headline: 'CS junior', defaultCvUrl: 'https://example.com/me.pdf' });
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ name: 'Renamed Student', headline: 'CS junior', defaultCvUrl: 'https://example.com/me.pdf' });
    expect((await User.findById(w.student._id).lean())?.name).toBe('Renamed Student');

    const escalate = await student.patch('/api/me/profile').send({ name: 'Renamed Student', role: 'OWNER' });
    expect(escalate.status).toBe(400);
    expect((await User.findById(w.student._id).lean())?.role).toBe('STUDENT');
  });

  it('restricts student-only routes to students', async () => {
    const w = await world();
    const recruiter = await as(w.recruiter);
    expect((await recruiter.get('/api/me/stats')).status).toBe(403);
    expect((await recruiter.get('/api/me/saved')).status).toBe(403);
    expect((await http.get('/api/me/applications')).status).toBe(401);
    const apply = await recruiter.post('/api/applications').send({ internshipId: MISSING_ID, cvUrl: 'https://example.com/cv.pdf' });
    expect(apply.status).toBe(403);
    expect((await recruiter.get(`/api/internships/${MISSING_ID}/viewer`)).body).toEqual({ application: null, saved: false });
  });
});

// ---------------------------------------------------------------------------------------------
// Career office review
// ---------------------------------------------------------------------------------------------

describe('career office review', () => {
  it('restricts review to career office admins and the owner', async () => {
    const w = await world();
    expect((await http.get('/api/review/pending')).status).toBe(401);
    expect((await (await as(w.student)).get('/api/review/pending')).status).toBe(403);
    expect((await (await as(w.recruiter)).get('/api/review/pending')).status).toBe(403);
    expect((await (await as(w.officer)).get('/api/review/pending')).status).toBe(200);
    expect((await (await as(w.owner)).get('/api/review/pending')).status).toBe(200);
  });

  it('shows the own office, its stats and only its own pending postings, oldest first', async () => {
    const w = await world();
    const other = await world();
    const base = { companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING' as const, deadlineDate: FUTURE };
    const first = await insertInternship({ ...base, title: 'First submitted' });
    const second = await insertInternship({ ...base, title: 'Second submitted' });
    await insertInternship({ ...base, careerOfficeId: other.office.id, title: 'Other office' });
    const officer = await as(w.officer);

    expect((await officer.get('/api/review/office')).body).toMatchObject({ id: w.office.id, name: w.office.name });
    // The owner has no office of their own. (Nest sends a bare null as an empty body; see report.)
    const ownerOffice = await (await as(w.owner)).get('/api/review/office');
    expect(ownerOffice.status).toBe(200);
    expect(['', 'null']).toContain(ownerOffice.text);
    const stats = await officer.get('/api/review/stats');
    expect(stats.status).toBe(200);
    expect(stats.body).toMatchObject({ PENDING: 2 });

    const pending = await officer.get('/api/review/pending?page=1');
    expect(pending.body.items.map((i: { id: string }) => i.id)).toEqual([first.id, second.id]);
    const ownerView = await (await as(w.owner)).get('/api/review/pending');
    expect(ownerView.body.total).toBe(3);

    const one = await officer.get(`/api/review/${first.id}`);
    expect(one.body).toMatchObject({ id: first.id, status: 'PENDING' });
  });

  it('approves a posting once, making it public; a second decision is a conflict', async () => {
    const w = await world();
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING', deadlineDate: FUTURE });
    const officer = await as(w.officer);
    expect((await http.get(`/api/internships/${posting.id}`)).status).toBe(404);

    const r = await officer.post(`/api/review/${posting.id}/decision`).send({ decision: 'APPROVE' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ id: posting.id, status: 'APPROVED' });
    expect((await Internship.findById(posting._id).lean())?.reviewedBy?.toString()).toBe(w.officer.id);
    expect((await http.get(`/api/internships/${posting.id}`)).status).toBe(200);

    const again = await officer.post(`/api/review/${posting.id}/decision`).send({ decision: 'REJECT', reason: 'Changed my mind entirely.' });
    expect(again.status).toBe(409);
    expect(again.body.error.message).toBe('This posting has already been approved.');
    expect((await officer.get('/api/review/history?status=APPROVED')).body.items.map((i: { id: string }) => i.id)).toEqual([posting.id]);
  });

  it('requires a reason to reject and records it', async () => {
    const w = await world();
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING', deadlineDate: FUTURE });
    const officer = await as(w.officer);
    const short = await officer.post(`/api/review/${posting.id}/decision`).send({ decision: 'REJECT', reason: 'No.' });
    expect(short.status).toBe(400);
    expect(short.body.error.fieldErrors.reason).toBeDefined();
    expect((await officer.post(`/api/review/${posting.id}/decision`).send({ decision: 'MAYBE' })).status).toBe(400);

    const r = await officer.post(`/api/review/${posting.id}/decision`).send({ decision: 'REJECT', reason: 'The description lacks any mentoring plan.' });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ status: 'REJECTED', rejectionReason: 'The description lacks any mentoring plan.' });
    const history = await officer.get('/api/review/history?status=REJECTED&page=1');
    expect(history.body.items.map((i: { id: string }) => i.id)).toEqual([posting.id]);
    expect((await officer.get('/api/review/history?status=APPROVED')).body.total).toBe(0);
  });

  it("hides another office's postings and blocks an inactive office", async () => {
    const w = await world();
    const other = await world();
    const foreign = await insertInternship({ companyId: other.company.id, careerOfficeId: other.office.id, createdBy: other.recruiter.id, status: 'PENDING', deadlineDate: FUTURE });
    const officer = await as(w.officer);
    expect((await officer.get(`/api/review/${foreign.id}`)).status).toBe(404);
    const decide = await officer.post(`/api/review/${foreign.id}/decision`).send({ decision: 'APPROVE' });
    expect(decide.status).toBe(404);
    expect((await officer.post(`/api/review/${MISSING_ID}/decision`).send({ decision: 'APPROVE' })).status).toBe(404);
    expect((await Internship.findById(foreign._id).lean())?.status).toBe('PENDING');

    // The owner can decide for any office.
    expect((await (await as(w.owner)).post(`/api/review/${foreign.id}/decision`).send({ decision: 'APPROVE' })).body.status).toBe('APPROVED');

    const own = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING', deadlineDate: FUTURE });
    await CareerOffice.updateOne({ _id: w.office._id }, { $set: { status: 'INACTIVE' } });
    const blocked = await officer.post(`/api/review/${own.id}/decision`).send({ decision: 'APPROVE' });
    expect(blocked.status).toBe(403);
    expect((await Internship.findById(own._id).lean())?.status).toBe('PENDING');
  });
});

// ---------------------------------------------------------------------------------------------
// Recruiter workspace
// ---------------------------------------------------------------------------------------------

describe('recruiter workspace', () => {
  it('shows the own company and stats, and is closed to other roles', async () => {
    const w = await world();
    const recruiter = await as(w.recruiter);
    const company = await recruiter.get('/api/recruiter/company');
    expect(company.status).toBe(200);
    expect(company.body).toMatchObject({ company: { id: w.company.id }, recruiters: [{ id: w.recruiter.id }] });
    const stats = await recruiter.get('/api/recruiter/stats');
    expect(stats.body).toHaveProperty('internshipsByStatus');
    expect(stats.body).toHaveProperty('applicationsByStatus');
    expect((await http.get('/api/recruiter/company')).status).toBe(401);
    expect((await (await as(w.student)).get('/api/recruiter/company')).status).toBe(403);
    expect((await (await as(w.owner)).get('/api/recruiter/internships')).status).toBe(403);
  });

  it('creates a posting that always starts PENDING, and lists it', async () => {
    const w = await world();
    const recruiter = await as(w.recruiter);
    const r = await recruiter.post('/api/recruiter/internships').send(postingInput(w.office.id, { deadlineDate: FUTURE, status: 'APPROVED' }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ title: 'Backend Engineering Intern', status: 'PENDING', company: { id: w.company.id }, careerOffice: { id: w.office.id } });
    expect((await Internship.findById(r.body.id).lean())?.status).toBe('PENDING');

    const list = await recruiter.get('/api/recruiter/internships?status=PENDING&page=1');
    expect(list.body.items.map((i: { id: string }) => i.id)).toEqual([r.body.id]);
    expect((await recruiter.get('/api/recruiter/internships?status=APPROVED')).body.total).toBe(0);
    expect((await recruiter.get(`/api/recruiter/internships/${r.body.id}`)).body.id).toBe(r.body.id);
  });

  it('refuses postings to an inactive office and from an inactive company', async () => {
    const w = await world();
    const recruiter = await as(w.recruiter);
    await CareerOffice.updateOne({ _id: w.office._id }, { $set: { status: 'INACTIVE' } });
    const r = await recruiter.post('/api/recruiter/internships').send(postingInput(w.office.id, { deadlineDate: FUTURE }));
    expect(r.status).toBe(400);
    expect(r.body.error.fieldErrors.careerOfficeId).toEqual(['Choose an active career office.']);
    await Company.updateOne({ _id: w.company._id }, { $set: { status: 'INACTIVE' } });
    expect((await recruiter.post('/api/recruiter/internships').send(postingInput(w.office.id, { deadlineDate: FUTURE }))).status).toBe(403);
    expect(await Internship.countDocuments()).toBe(0);
  });

  it('edits a reviewed posting back into review and closes it for applications', async () => {
    const w = await world();
    const other = await world();
    const recruiter = await as(w.recruiter);
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: FUTURE });

    const edited = await recruiter.patch(`/api/recruiter/internships/${posting.id}`).send(postingInput(w.office.id, { deadlineDate: FUTURE, title: 'Edited Intern Title' }));
    expect(edited.status).toBe(200);
    expect(edited.body).toMatchObject({ title: 'Edited Intern Title', status: 'PENDING' });
    expect((await http.get(`/api/internships/${posting.id}`)).status).toBe(404);

    await Internship.updateOne({ _id: posting._id }, { $set: { status: 'APPROVED' } });
    const closed = await recruiter.patch(`/api/recruiter/internships/${posting.id}/open`).send({ isOpen: false });
    expect(closed.status).toBe(200);
    expect(closed.body).toEqual({ ok: true });
    expect((await Internship.findById(posting._id).lean())?.isOpen).toBe(false);
    expect((await http.get(`/api/internships/${posting.id}`)).body.acceptingApplications).toBe(false);

    // Another company's recruiter cannot see or touch it.
    const foreign = await as(other.recruiter);
    expect((await foreign.get(`/api/recruiter/internships/${posting.id}`)).status).toBe(404);
    expect((await foreign.patch(`/api/recruiter/internships/${posting.id}`).send(postingInput(other.office.id, { deadlineDate: FUTURE }))).status).toBe(404);
    expect((await foreign.patch(`/api/recruiter/internships/${posting.id}/open`).send({ isOpen: true })).status).toBe(404);
    expect((await Internship.findById(posting._id).lean())?.title).toBe('Edited Intern Title');
  });

  it('moves applicants through the workflow and rejects invalid transitions', async () => {
    const w = await world();
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: FUTURE });
    const applied = await (await as(w.student)).post('/api/applications').send({ internshipId: posting.id, cvUrl: 'https://example.com/cv.pdf' });
    const recruiter = await as(w.recruiter);

    const list = await recruiter.get(`/api/recruiter/applications?internshipId=${posting.id}&status=APPLIED&page=1`);
    expect(list.body.items.map((a: { id: string }) => a.id)).toEqual([applied.body.id]);
    expect((await recruiter.get('/api/recruiter/applications?internshipId=bogus')).status).toBe(404);
    const otherPosting = await insertInternship({ companyId: (await createCompany()).id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: FUTURE });
    expect((await recruiter.get(`/api/recruiter/applications?internshipId=${otherPosting.id}`)).status).toBe(404);

    const moved = await recruiter.post(`/api/recruiter/applications/${applied.body.id}/status`).send({ to: 'SHORTLISTED', note: 'Strong CV' });
    expect(moved.status).toBe(201);
    expect(moved.body).toMatchObject({ status: 'SHORTLISTED', allowedNext: ['INTERVIEW', 'REJECTED'] });
    expect(moved.body.history.at(-1)).toMatchObject({ from: 'APPLIED', to: 'SHORTLISTED' });
    expect((await Application.findById(applied.body.id).lean())?.status).toBe('SHORTLISTED');

    const skip = await recruiter.post(`/api/recruiter/applications/${applied.body.id}/status`).send({ to: 'APPLIED' });
    expect(skip.status).toBe(400);
    const same = await recruiter.post(`/api/recruiter/applications/${applied.body.id}/status`).send({ to: 'SHORTLISTED' });
    expect(same.status).toBe(400);
    expect(same.body.error.message).toBe('The application is already shortlisted.');
    expect((await recruiter.post(`/api/recruiter/applications/${applied.body.id}/status`).send({ to: 'HIRED' })).status).toBe(400);
    expect((await recruiter.post(`/api/recruiter/applications/${MISSING_ID}/status`).send({ to: 'REJECTED' })).status).toBe(404);

    const one = await recruiter.get(`/api/recruiter/applications/${applied.body.id}`);
    expect(one.body).toMatchObject({ id: applied.body.id, status: 'SHORTLISTED', student: { id: w.student.id } });
    expect((await recruiter.get(`/api/recruiter/applications/${MISSING_ID}`)).status).toBe(404);
  });

  it('exports filtered applicants as CSV', async () => {
    const w = await world();
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, deadlineDate: FUTURE, title: 'Mobile Intern' });
    await (await as(w.student)).post('/api/applications').send({ internshipId: posting.id, cvUrl: 'https://example.com/cv.pdf' });
    const r = await (await as(w.recruiter)).get(`/api/recruiter/applications?format=csv&internshipId=${posting.id}`);
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.headers['content-disposition']).toMatch(/^attachment; filename="applicants-\d{4}-\d{2}-\d{2}\.csv"$/);
    const lines = r.text.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines[0]).toBe('"Student","University","Internship","Status","Applied at","CV link"');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(`"${w.student.name}"`);
    expect(lines[1]).toContain('"Mobile Intern","Applied"');
    const none = await (await as(w.recruiter)).get('/api/recruiter/applications?format=csv&status=OFFER');
    expect(none.text.replace(/^\uFEFF/, '').trim().split('\r\n')).toHaveLength(1);
  });
});
