/**
 * HTTP tests of the Owner console (/api/owner/*) and the Development Journey CMS
 * (/api/owner/journey/*): the real Nest application, guards and domain layer against an
 * in-memory MongoDB. Every write is read back through the API or the database.
 */
import { mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import sharp from 'sharp';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog, ChangelogEntry, Company, CareerOffice, PlatformSettings, TeamMember, User } from '@ijb/api/database';
import { LocalDiskAdapter, getStorage, setStorageForTests } from '@ijb/api/storage';
import { createApp } from '../../api/src/app';
import { loadEnv } from '../../api/src/config/env';
import { SESSION_COOKIE, signSession } from '../../api/src/http/session';
import { createUser, insertInternship, world } from '../support/fixtures';

let app: INestApplication;
let http: ReturnType<typeof request>;
const CSRF = { 'X-IJB-CSRF': '1' };

beforeAll(async () => {
  process.env.AUTH_SECRET = 'owner-test-secret-0123456789-0123456789-abcdef';
  process.env.MONGODB_URI = process.env.TEST_MONGODB_URI;
  process.env.WEB_URL = 'http://localhost:3000';
  process.env.AUTH_GOOGLE_ID = '';
  process.env.AUTH_GOOGLE_SECRET = '';
  loadEnv();
  setStorageForTests(new LocalDiskAdapter(mkdtempSync(path.join(os.tmpdir(), 'ijb-owner-'))));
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

/** A small client that is signed in as `u` and sends the CSRF header on writes. */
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

const MISSING_ID = '0123456789abcdef01234567';
/** A deadline comfortably in the future, whatever day the suite runs. */
const FUTURE = new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10);

const companyBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'Nile Robotics',
  description: 'Robotics for agriculture.',
  website: 'https://nile-robotics.example.com',
  industry: 'Robotics',
  contactEmail: 'hr@nile-robotics.example.com',
  contactPhone: '+20 100 000 0000',
  ...overrides,
});

const officeBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'Faculty of Engineering Careers',
  university: 'Egypt-Japan University',
  description: 'Reviews engineering postings.',
  contactEmail: 'careers@ejust.example.edu',
  ...overrides,
});

async function apply(student: U, internshipId: string) {
  const r = await (await as(student)).post('/api/applications').send({ internshipId, cvUrl: 'https://example.com/cv.pdf' });
  expect(r.status).toBe(201);
  return r.body as { id: string };
}

// ---------------------------------------------------------------------------------------------
// Access control applies to the whole console
// ---------------------------------------------------------------------------------------------

describe('owner console access', () => {
  it.each([
    ['/api/owner/users'],
    ['/api/owner/companies'],
    ['/api/owner/career-offices'],
    ['/api/owner/internships'],
    ['/api/owner/applications'],
    ['/api/owner/audit'],
    ['/api/owner/settings'],
    ['/api/owner/journey/entries'],
    ['/api/owner/journey/team'],
  ])('answers 401 to anonymous and 403 to every non-owner role on %s', async (route) => {
    const w = await world();
    const anon = await http.get(route);
    expect(anon.status).toBe(401);
    expect(anon.body.error.code).toBe('UNAUTHENTICATED');
    for (const u of [w.student, w.recruiter, w.officer]) {
      const r = await (await as(u)).get(route);
      expect(r.status).toBe(403);
      expect(r.body.error.code).toBe('FORBIDDEN');
    }
    expect((await (await as(w.owner)).get(route)).status).toBe(200);
  });

  it('rejects owner writes from a non-owner before any change is made', async () => {
    const w = await world();
    const r = await (await as(w.recruiter)).post('/api/owner/companies').send(companyBody());
    expect(r.status).toBe(403);
    expect(await Company.countDocuments({ name: 'Nile Robotics' })).toBe(0);
  });
});

// ---------------------------------------------------------------------------------------------
// Overview, users
// ---------------------------------------------------------------------------------------------

describe('overview and users', () => {
  it('computes live platform totals', async () => {
    const w = await world();
    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING' });
    const r = await (await as(w.owner)).get('/api/owner/overview');
    expect(r.status).toBe(200);
    expect(r.body.totals).toMatchObject({ users: 4, students: 1, recruiters: 1, careerOfficeAdmins: 1, owners: 1, companies: 1, internships: 1 });
    expect(r.body.internshipsByStatus.PENDING).toBe(1);
    expect(Array.isArray(r.body.trend)).toBe(true);
  });

  it('lists, searches and filters users', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const all = await owner.get('/api/owner/users');
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(4);
    const students = await owner.get('/api/owner/users?role=STUDENT&status=ACTIVE&page=1');
    expect(students.body.items.map((u: { id: string }) => u.id)).toEqual([w.student.id]);
    const byEmail = await owner.get(`/api/owner/users?q=${encodeURIComponent(w.recruiter.email)}`);
    expect(byEmail.body.items).toHaveLength(1);
    expect(byEmail.body.items[0]).toMatchObject({ email: w.recruiter.email, role: 'RECRUITER', company: { id: w.company.id } });
    // An unknown role filter is ignored rather than failing
    expect((await owner.get('/api/owner/users?role=HACKER')).body.total).toBe(4);
  });

  it('exports users as a CSV attachment', async () => {
    const w = await world();
    const r = await (await as(w.owner)).get('/api/owner/users?format=csv&role=RECRUITER');
    expect(r.status).toBe(200);
    expect(r.headers['content-type']).toContain('text/csv');
    expect(r.headers['content-disposition']).toMatch(/^attachment; filename="users-\d{4}-\d{2}-\d{2}\.csv"$/);
    const lines = r.text.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines[0]).toBe('"Name","Email","Role","Status","University","Company","Career office","Joined","Last sign-in"');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(`"${w.recruiter.email}","Recruiter","ACTIVE"`);
    expect(lines[1]).toContain(`"${w.company.name}"`);
  });

  it('shows one user in detail and 404s an unknown one', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const r = await owner.get(`/api/owner/users/${w.student.id}`);
    expect(r.status).toBe(200);
    expect(r.body.user).toMatchObject({ id: w.student.id, role: 'STUDENT' });
    expect(r.body.applicationCount).toBe(0);
    const missing = await owner.get(`/api/owner/users/${MISSING_ID}`);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    expect((await owner.get('/api/owner/users/not-an-id')).status).toBe(400);
  });

  it('grants a role, persists it and ends the old session', async () => {
    const w = await world();
    const oldCookie = await cookieFor(w.student);
    const r = await (await as(w.owner)).patch(`/api/owner/users/${w.student.id}/role`).send({ role: 'RECRUITER', companyId: w.company.id });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: w.student.id, role: 'RECRUITER', roleSource: 'ADMIN_GRANT', company: { id: w.company.id } });
    const stored = await User.findById(w.student._id).lean();
    expect(stored?.role).toBe('RECRUITER');
    expect(stored?.companyId?.toString()).toBe(w.company.id);
    expect((await http.get('/api/me').set('Cookie', oldCookie)).body.actor).toBeNull();
  });

  it('refuses invalid role changes', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const self = await owner.patch(`/api/owner/users/${w.owner.id}/role`).send({ role: 'STUDENT' });
    expect(self.status).toBe(403);
    const invalid = await owner.patch(`/api/owner/users/${w.student.id}/role`).send({ role: 'RECRUITER' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION');
    const noSuchUser = await owner.patch(`/api/owner/users/${MISSING_ID}/role`).send({ role: 'STUDENT' });
    expect(noSuchUser.status).toBe(404);
    await Company.updateOne({ _id: w.company._id }, { $set: { status: 'INACTIVE' } });
    const inactive = await owner.patch(`/api/owner/users/${w.student.id}/role`).send({ role: 'RECRUITER', companyId: w.company.id });
    expect(inactive.status).toBe(404);
    expect((await User.findById(w.student._id).lean())?.role).toBe('STUDENT');
  });

  it('assigns a career office role and keeps at least one active owner', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const toOffice = await owner.patch(`/api/owner/users/${w.student.id}/role`).send({ role: 'CAREER_OFFICE', careerOfficeId: w.office.id });
    expect(toOffice.status).toBe(200);
    expect(toOffice.body.careerOffice).toEqual({ id: w.office.id, name: w.office.name });

    // Demoting an owner is refused whenever the platform has at most one ACTIVE owner
    // (the second owner here is suspended, so only the caller counts).
    const other = await createUser('OWNER', { status: 'SUSPENDED' });
    const demote = await owner.patch(`/api/owner/users/${other.id}/role`).send({ role: 'STUDENT' });
    expect(demote.status).toBe(409);
    expect(demote.body.error.code).toBe('CONFLICT');
    expect((await User.findById(other._id).lean())?.role).toBe('OWNER');
  });

  it('suspends and reactivates a user; suspension signs them out at once', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const studentCookie = await cookieFor(w.student);
    const r = await owner.patch(`/api/owner/users/${w.student.id}/status`).send({ status: 'SUSPENDED', reason: 'Spam applications' });
    expect(r.status).toBe(200);
    expect(r.body.status).toBe('SUSPENDED');
    expect((await User.findById(w.student._id).lean())?.suspendedReason).toBe('Spam applications');
    expect((await http.get('/api/me/profile').set('Cookie', studentCookie)).status).toBe(401);

    const back = await owner.patch(`/api/owner/users/${w.student.id}/status`).send({ status: 'ACTIVE' });
    expect(back.body.status).toBe('ACTIVE');
    const audit = await owner.get('/api/owner/audit?action=USER_SUSPENDED');
    expect(audit.body.items).toHaveLength(1);
    expect(audit.body.items[0].summary).toContain(w.student.email);
  });

  it('refuses to suspend yourself or another owner', async () => {
    const w = await world();
    const owner = await as(w.owner);
    expect((await owner.patch(`/api/owner/users/${w.owner.id}/status`).send({ status: 'SUSPENDED' })).status).toBe(403);
    const other = await createUser('OWNER');
    expect((await owner.patch(`/api/owner/users/${other.id}/status`).send({ status: 'SUSPENDED' })).status).toBe(403);
    expect((await owner.patch(`/api/owner/users/${w.student.id}/status`).send({ status: 'GONE' })).status).toBe(400);
    expect((await owner.patch(`/api/owner/users/${MISSING_ID}/status`).send({ status: 'SUSPENDED' })).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------------------------
// Companies and career offices
// ---------------------------------------------------------------------------------------------

describe('companies', () => {
  it('creates a company, lists it and shows its detail', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const created = await owner.post('/api/owner/companies').send(companyBody());
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Nile Robotics', slug: 'nile-robotics', status: 'ACTIVE', contactPhone: '+20 100 000 0000' });

    const second = await owner.post('/api/owner/companies').send(companyBody());
    expect(second.status).toBe(201);
    expect(second.body.slug).toBe('nile-robotics-2');

    const list = await owner.get('/api/owner/companies?q=nile&status=ACTIVE&page=1');
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(2);
    expect(list.body.items[0]).toMatchObject({ recruiterCount: 0, internshipCount: 0 });

    const options = await owner.get('/api/owner/companies/options');
    expect(options.body.map((o: { name: string }) => o.name).sort()).toEqual([w.company.name, 'Nile Robotics', 'Nile Robotics'].sort());

    const detail = await owner.get(`/api/owner/companies/${w.company.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.company.id).toBe(w.company.id);
    expect(detail.body.recruiters.map((r: { id: string }) => r.id)).toEqual([w.recruiter.id]);
    expect((await owner.get(`/api/owner/companies/${MISSING_ID}`)).status).toBe(404);
  });

  it('validates the company form', async () => {
    const w = await world();
    const r = await (await as(w.owner)).post('/api/owner/companies').send({ name: 'X', industry: '', contactEmail: 'nope' });
    expect(r.status).toBe(400);
    expect(Object.keys(r.body.error.fieldErrors)).toEqual(expect.arrayContaining(['name', 'industry', 'contactEmail']));
  });

  it('updates a company and changes its status, ending its recruiters’ sessions', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const updated = await owner.patch(`/api/owner/companies/${w.company.id}`).send(companyBody({ name: 'Renamed Co', website: '' }));
    expect(updated.status).toBe(200);
    expect(updated.body).toMatchObject({ name: 'Renamed Co', website: null });
    expect((await Company.findById(w.company._id).lean())?.name).toBe('Renamed Co');
    expect((await owner.patch(`/api/owner/companies/${MISSING_ID}`).send(companyBody())).status).toBe(404);

    const recruiterCookie = await cookieFor(w.recruiter);
    const status = await owner.patch(`/api/owner/companies/${w.company.id}/status`).send({ status: 'INACTIVE' });
    expect(status.status).toBe(200);
    expect(status.body.status).toBe('INACTIVE');
    expect((await http.get('/api/recruiter/company').set('Cookie', recruiterCookie)).status).toBe(401);
    expect((await owner.patch(`/api/owner/companies/${w.company.id}/status`).send({ status: 'MAYBE' })).status).toBe(400);
    expect((await owner.patch(`/api/owner/companies/${MISSING_ID}/status`).send({ status: 'ACTIVE' })).status).toBe(404);
    const inactiveList = await owner.get('/api/owner/companies?status=INACTIVE');
    expect(inactiveList.body.items.map((c: { id: string }) => c.id)).toEqual([w.company.id]);
  });

  it('authorizes and revokes a recruiter email', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const route = `/api/owner/companies/${w.company.id}/emails`;
    const added = await owner.post(route).send({ email: w.student.email });
    expect(added.status).toBe(201);
    expect(added.body).toEqual({ ok: true });
    // The registered student becomes a recruiter of that company immediately.
    let stored = await User.findById(w.student._id).lean();
    expect(stored).toMatchObject({ role: 'RECRUITER', roleSource: 'EMAIL_AUTHORIZATION' });
    expect(stored?.companyId?.toString()).toBe(w.company.id);
    const detail = await owner.get(`/api/owner/companies/${w.company.id}`);
    expect(detail.body.authorizedEmails).toEqual([expect.objectContaining({ email: w.student.email, user: expect.objectContaining({ id: w.student.id }) })]);

    const dup = await owner.post(route).send({ email: w.student.email });
    expect(dup.status).toBe(409);
    expect((await owner.post(route).send({ email: 'not-an-email' })).status).toBe(400);
    expect((await owner.post(`/api/owner/companies/${MISSING_ID}/emails`).send({ email: 'x@example.com' })).status).toBe(404);

    const revoked = await owner.post(`${route}/revoke`).send({ email: w.student.email });
    expect(revoked.status).toBe(201);
    stored = await User.findById(w.student._id).lean();
    expect(stored).toMatchObject({ role: 'STUDENT', companyId: null });
    expect((await owner.post(`${route}/revoke`).send({ email: w.student.email })).status).toBe(404);
  });
});

describe('career offices', () => {
  it('creates, lists, shows and updates an office', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const created = await owner.post('/api/owner/career-offices').send(officeBody());
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: 'Faculty of Engineering Careers', status: 'ACTIVE', adminEmailCount: 0 });
    expect((await owner.post('/api/owner/career-offices').send({ name: '' })).status).toBe(400);

    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING' });
    const list = await owner.get('/api/owner/career-offices?status=ACTIVE&page=1');
    expect(list.body.total).toBe(2);
    const mine = list.body.items.find((o: { id: string }) => o.id === w.office.id);
    expect(mine.pendingCount).toBe(1);
    expect((await owner.get('/api/owner/career-offices?q=Faculty')).body.items).toHaveLength(1);

    const detail = await owner.get(`/api/owner/career-offices/${w.office.id}`);
    expect(detail.status).toBe(200);
    expect(detail.body.postingCounts).toEqual({ PENDING: 1 });
    expect((await owner.get(`/api/owner/career-offices/${MISSING_ID}`)).status).toBe(404);

    const updated = await owner.patch(`/api/owner/career-offices/${created.body.id}`).send(officeBody({ name: 'Engineering Careers Hub' }));
    expect(updated.status).toBe(200);
    expect((await CareerOffice.findById(created.body.id).lean())?.name).toBe('Engineering Careers Hub');
    expect((await owner.patch(`/api/owner/career-offices/${MISSING_ID}`).send(officeBody())).status).toBe(404);
  });

  it('deactivates an office and manages its administrator emails', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const officerCookie = await cookieFor(w.officer);
    const off = await owner.patch(`/api/owner/career-offices/${w.office.id}/status`).send({ status: 'INACTIVE' });
    expect(off.status).toBe(200);
    expect(off.body.status).toBe('INACTIVE');
    expect((await http.get('/api/review/pending').set('Cookie', officerCookie)).status).toBe(401);
    expect((await owner.patch(`/api/owner/career-offices/${MISSING_ID}/status`).send({ status: 'ACTIVE' })).status).toBe(404);
    await owner.patch(`/api/owner/career-offices/${w.office.id}/status`).send({ status: 'ACTIVE' });

    const route = `/api/owner/career-offices/${w.office.id}/emails`;
    expect((await owner.post(route).send({ email: w.student.email })).status).toBe(201);
    expect(await User.findById(w.student._id).lean()).toMatchObject({ role: 'CAREER_OFFICE' });
    // The same address may not also be a company recruiter.
    const clash = await owner.post(`/api/owner/companies/${w.company.id}/emails`).send({ email: w.student.email });
    expect(clash.status).toBe(409);
    expect(clash.body.error.message).toContain('career office');
    expect((await owner.post(`/api/owner/career-offices/${MISSING_ID}/emails`).send({ email: 'a@b.example' })).status).toBe(404);

    expect((await owner.post(`${route}/revoke`).send({ email: w.student.email })).status).toBe(201);
    expect(await User.findById(w.student._id).lean()).toMatchObject({ role: 'STUDENT', careerOfficeId: null });
    expect((await owner.post(`${route}/revoke`).send({ email: w.student.email })).status).toBe(404);
  });
});

// ---------------------------------------------------------------------------------------------
// Internships, applications, audit, settings
// ---------------------------------------------------------------------------------------------

describe('internships and applications (read-only for the owner)', () => {
  it('lists every posting with filters and shows one', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const pending = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, status: 'PENDING', title: 'Firmware Intern' });
    await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, title: 'Data Intern' });
    expect((await owner.get('/api/owner/internships')).body.total).toBe(2);
    const filtered = await owner.get(`/api/owner/internships?status=PENDING&companyId=${w.company.id}&page=1`);
    expect(filtered.body.items.map((i: { id: string }) => i.id)).toEqual([pending.id]);
    expect((await owner.get('/api/owner/internships?q=Data')).body.items[0].title).toBe('Data Intern');

    const one = await owner.get(`/api/owner/internships/${pending.id}`);
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ id: pending.id, status: 'PENDING', company: { id: w.company.id } });
    expect((await owner.get(`/api/owner/internships/${MISSING_ID}`)).status).toBe(404);
  });

  it('lists, filters, exports and shows applications', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const posting = await insertInternship({ companyId: w.company.id, careerOfficeId: w.office.id, createdBy: w.recruiter.id, title: 'QA Intern', deadlineDate: FUTURE });
    const appl = await apply(w.student, posting.id);

    const list = await owner.get(`/api/owner/applications?companyId=${w.company.id}&internshipId=${posting.id}&status=APPLIED&page=1`);
    expect(list.status).toBe(200);
    expect(list.body.items.map((a: { id: string }) => a.id)).toEqual([appl.id]);
    expect(list.body.items[0].student.email).toBe(w.student.email);
    expect((await owner.get('/api/owner/applications?status=OFFER')).body.total).toBe(0);

    const csv = await owner.get('/api/owner/applications?format=csv');
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.headers['content-disposition']).toMatch(/applications-\d{4}-\d{2}-\d{2}\.csv/);
    const lines = csv.text.replace(/^\uFEFF/, '').trim().split('\r\n');
    expect(lines[0]).toContain('"Student","Email","University","Company","Internship","Status"');
    expect(lines[1]).toContain(`"${w.student.email}"`);
    expect(lines[1]).toContain('"QA Intern","Applied"');
    expect(lines[1]).toContain('"https://example.com/cv.pdf"');

    const one = await owner.get(`/api/owner/applications/${appl.id}`);
    expect(one.status).toBe(200);
    expect(one.body).toMatchObject({ id: appl.id, status: 'APPLIED', internship: { id: posting.id } });
    expect((await owner.get(`/api/owner/applications/${MISSING_ID}`)).status).toBe(404);
  });
});

describe('audit log and settings', () => {
  it('records owner actions in a searchable audit log', async () => {
    const w = await world();
    const owner = await as(w.owner);
    await owner.post('/api/owner/companies').send(companyBody({ name: 'Audit Target Ltd' }));
    const r = await owner.get('/api/owner/audit?action=COMPANY_CREATED&q=Audit%20Target&page=1');
    expect(r.status).toBe(200);
    expect(r.body.items).toHaveLength(1);
    expect(r.body.items[0]).toMatchObject({ action: 'COMPANY_CREATED', actorEmail: w.owner.email, targetType: 'Company' });
    expect((await owner.get('/api/owner/audit?q=no-such-thing')).body.total).toBe(0);
    expect(await AuditLog.countDocuments({ action: 'COMPANY_CREATED' })).toBe(1);
  });

  it('reads defaults and saves validated settings', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const initial = await owner.get('/api/owner/settings');
    expect(initial.status).toBe(200);
    expect(initial.body).toHaveProperty('platformName');
    expect(initial.body).toHaveProperty('studentAccessPolicy');

    const body = { platformName: 'EJUST Internships', studentAccessPolicy: 'UNIVERSITY_EMAIL', universityDomains: [{ domain: 'EJUST.edu.eg', name: 'E-JUST' }] };
    const saved = await owner.put('/api/owner/settings').send(body);
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({ platformName: 'EJUST Internships', studentAccessPolicy: 'UNIVERSITY_EMAIL', universityDomains: [{ domain: 'ejust.edu.eg', name: 'E-JUST' }] });
    expect((await PlatformSettings.findOne({ key: 'platform' }).lean())?.platformName).toBe('EJUST Internships');
    expect((await owner.get('/api/owner/settings')).body.platformName).toBe('EJUST Internships');

    const bad = await owner.put('/api/owner/settings').send({ ...body, universityDomains: [{ domain: 'not a domain', name: 'X' }] });
    expect(bad.status).toBe(400);
    expect(bad.body.error.fieldErrors['universityDomains.0.domain']).toBeDefined();
  });
});

// ---------------------------------------------------------------------------------------------
// Development Journey CMS
// ---------------------------------------------------------------------------------------------

const entryBody = (overrides: Record<string, unknown> = {}) => ({
  slug: 'google-sign-in',
  chapter: 4,
  title: 'Google sign-in',
  tagline: 'One click to get started',
  date: '2026-11-02',
  sprint: 2,
  category: 'security',
  summary: 'Students and staff sign in with their Google accounts.',
  storyIds: ['IJB-5'],
  workStatus: 'completed',
  links: [{ kind: 'pr', label: 'PR #12', url: 'https://github.com/example/repo/pull/12' }],
  ...overrides,
});

const png = (w = 6, h = 4) => sharp({ create: { width: w, height: h, channels: 3, background: '#3366cc' } }).png().toBuffer();

async function newEntry(owner: Awaited<ReturnType<typeof as>>, overrides: Record<string, unknown> = {}) {
  const r = await owner.post('/api/owner/journey/entries').send(entryBody(overrides));
  expect(r.status).toBe(201);
  return r.body as { id: string; slug: string; images: { id: string; key: string }[] };
}

describe('journey CMS: entries', () => {
  it('creates a draft, edits it and publishes it to the public site', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const entry = await newEntry(owner);
    expect(entry).toMatchObject({ slug: 'google-sign-in', publishState: 'draft', origin: 'cms', storyIds: ['IJB-5'] });
    expect((await http.get('/api/journey/entries/google-sign-in')).status).toBe(404);

    const edited = await owner.patch(`/api/owner/journey/entries/${entry.id}`).send(entryBody({ title: 'Google sign-in with PKCE' }));
    expect(edited.status).toBe(200);
    expect(edited.body.title).toBe('Google sign-in with PKCE');

    const published = await owner.patch(`/api/owner/journey/entries/${entry.id}/publish-state`).send({ publishState: 'published' });
    expect(published.status).toBe(200);
    expect(published.body.publishState).toBe('published');
    expect(published.body.publishedAt).toBeTruthy();
    const pub = await http.get('/api/journey/entries/google-sign-in');
    expect(pub.status).toBe(200);
    expect(pub.body.title).toBe('Google sign-in with PKCE');

    const archived = await owner.patch(`/api/owner/journey/entries/${entry.id}/publish-state`).send({ publishState: 'archived' });
    expect(archived.body.publishState).toBe('archived');
    expect((await http.get('/api/journey/entries/google-sign-in')).status).toBe(404);
    expect((await owner.get('/api/owner/journey/entries?publishState=archived')).body).toHaveLength(1);
    expect((await owner.get('/api/owner/journey/entries?publishState=draft')).body).toHaveLength(0);
  });

  it('validates entries and rejects a duplicate slug', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const invalid = await owner.post('/api/owner/journey/entries').send(entryBody({ slug: 'Bad Slug!', storyIds: ['JIRA-1'] }));
    expect(invalid.status).toBe(400);
    expect(Object.keys(invalid.body.error.fieldErrors)).toEqual(expect.arrayContaining(['slug', 'storyIds.0']));

    const first = await newEntry(owner);
    const dup = await owner.post('/api/owner/journey/entries').send(entryBody({ title: 'Another one' }));
    expect(dup.status).toBe(400);
    expect(dup.body.error.fieldErrors.slug).toEqual(['This slug is already used by another entry.']);

    const other = await newEntry(owner, { slug: 'second-entry' });
    const clash = await owner.patch(`/api/owner/journey/entries/${other.id}`).send(entryBody({ slug: first.slug }));
    expect(clash.status).toBe(400);
    expect(clash.body.error.fieldErrors.slug).toBeDefined();
    expect(await ChangelogEntry.countDocuments()).toBe(2);
  });

  it('reads one entry for editing and 404s unknown ids', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const entry = await newEntry(owner);
    const r = await owner.get(`/api/owner/journey/entries/${entry.id}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: entry.id, links: [{ kind: 'pr', label: 'PR #12' }] });
    expect((await owner.get(`/api/owner/journey/entries/${MISSING_ID}`)).status).toBe(404);
    expect((await owner.patch(`/api/owner/journey/entries/${MISSING_ID}`).send(entryBody())).status).toBe(404);
    expect((await owner.patch(`/api/owner/journey/entries/${MISSING_ID}/publish-state`).send({ publishState: 'published' })).status).toBe(404);
    expect((await owner.patch(`/api/owner/journey/entries/${entry.id}/publish-state`).send({ publishState: 'live' })).status).toBe(400);
  });
});

describe('journey CMS: screenshots', () => {
  it('uploads, previews, edits, reorders and removes screenshots', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const entry = await newEntry(owner);
    const up = await owner
      .post(`/api/owner/journey/entries/${entry.id}/images`)
      .field('meta', JSON.stringify({ type: 'before', caption: 'Old login', alt: 'Login page before', pairId: 'login' }))
      .attach('files', await png(8, 5), 'login-before.png')
      .attach('files', await png(3, 3), 'second.png');
    expect(up.status).toBe(201);
    expect(up.body.images).toHaveLength(2);
    const [a, b] = up.body.images as { id: string; key: string; type: string; width: number; height: number; mime: string; pairId: string; caption: string }[];
    expect(a).toMatchObject({ type: 'before', width: 8, height: 5, mime: 'image/png', pairId: 'login', caption: 'Old login' });
    expect(a.key).toMatch(/^changelog\/google-sign-in\/[0-9a-f]{16}\.png$/);

    // The owner can preview a draft's screenshot; the public cannot.
    const preview = await owner.get(`/api/owner/journey/media/${a.key}`);
    expect(preview.status).toBe(200);
    expect(preview.headers['content-type']).toBe('image/png');
    expect(preview.headers['cache-control']).toBe('private, max-age=300');
    expect((await sharp(preview.body as Buffer).metadata()).width).toBe(8);
    expect((await http.get(`/api/journey/media/${a.key}`)).status).toBe(404);

    const edited = await owner
      .patch(`/api/owner/journey/entries/${entry.id}/images/${b.id}`)
      .send({ type: 'after', caption: 'New login', alt: 'Login page after', pairId: 'login', downloadName: 'ijb-5-login-after' });
    expect(edited.status).toBe(200);
    const editedB = edited.body.images.find((i: { id: string }) => i.id === b.id);
    expect(editedB).toMatchObject({ type: 'after', caption: 'New login', downloadName: 'IJB-5-login-after' });
    expect((await owner.patch(`/api/owner/journey/entries/${entry.id}/images/${MISSING_ID}`).send({ type: 'after' })).status).toBe(404);
    expect((await owner.patch(`/api/owner/journey/entries/${entry.id}/images/${b.id}`).send({ type: 'poster' })).status).toBe(400);

    const reordered = await owner.put(`/api/owner/journey/entries/${entry.id}/images/order`).send({ ids: [b.id, a.id] });
    expect(reordered.status).toBe(200);
    expect(reordered.body.images.map((i: { id: string }) => i.id)).toEqual([b.id, a.id]);
    expect((await owner.put(`/api/owner/journey/entries/${MISSING_ID}/images/order`).send({ ids: [] })).status).toBe(404);
    expect((await owner.put(`/api/owner/journey/entries/${entry.id}/images/order`).send({ ids: 'nope' })).status).toBe(400);

    const removed = await owner.del(`/api/owner/journey/entries/${entry.id}/images/${a.id}`);
    expect(removed.status).toBe(200);
    expect(removed.body.images.map((i: { id: string }) => i.id)).toEqual([b.id]);
    expect(await getStorage().get(a.key)).toBeNull();
    expect((await owner.get(`/api/owner/journey/media/${a.key}`)).status).toBe(404);
    expect((await owner.del(`/api/owner/journey/entries/${entry.id}/images/${a.id}`)).status).toBe(404);
    expect((await owner.del(`/api/owner/journey/entries/${MISSING_ID}/images/${a.id}`)).status).toBe(404);
  });

  it('rejects uploads that are not real images or lack metadata', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const entry = await newEntry(owner);
    const route = `/api/owner/journey/entries/${entry.id}/images`;

    const fake = await owner.post(route).field('meta', JSON.stringify({ type: 'gallery' })).attach('files', Buffer.from('<?php echo 1; ?>'), 'shell.png');
    expect(fake.status).toBe(400);
    expect(fake.body.error.message).toBe('shell.png: not a valid image.');

    const gif = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#000' } }).gif().toBuffer();
    const wrongFormat = await owner.post(route).field('meta', JSON.stringify({ type: 'gallery' })).attach('files', gif, 'anim.gif');
    expect(wrongFormat.status).toBe(400);
    expect(wrongFormat.body.error.message).toContain('only PNG, JPEG and WebP');

    const none = await owner.post(route).field('meta', JSON.stringify({ type: 'gallery' }));
    expect(none.status).toBe(400);
    expect(none.body.error.message).toBe('Choose at least one image.');

    const brokenMeta = await owner.post(route).field('meta', '{not json').attach('files', await png(), 'a.png');
    expect(brokenMeta.status).toBe(400);
    expect(brokenMeta.body.error.code).toBe('VALIDATION');

    const noMeta = await owner.post(route).attach('files', await png(), 'a.png');
    expect(noMeta.status).toBe(400);
    expect(noMeta.body.error.fieldErrors.type).toBeDefined();

    expect((await owner.post(`/api/owner/journey/entries/${MISSING_ID}/images`).field('meta', JSON.stringify({ type: 'gallery' })).attach('files', await png(), 'a.png')).status).toBe(404);
    expect((await ChangelogEntry.findById(entry.id).lean())?.images).toHaveLength(0);
  });

  it('answers 413 for a file above the size limit', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const entry = await newEntry(owner);
    const r = await owner
      .post(`/api/owner/journey/entries/${entry.id}/images`)
      .field('meta', JSON.stringify({ type: 'gallery' }))
      .attach('files', Buffer.alloc(8 * 1024 * 1024 + 1, 1), 'huge.png');
    expect(r.status).toBe(413);
    expect(r.body.error).toMatchObject({ code: 'HTTP_413', message: 'The upload is too large.' });
  });

  it('serves owner media with a content type from the extension, and 404s missing keys', async () => {
    const w = await world();
    const owner = await as(w.owner);
    await getStorage().put('changelog/x/raw.webp', Buffer.from('RIFFxxxxWEBP'), 'image/webp');
    await getStorage().put('changelog/x/raw.bin', Buffer.from([1, 2, 3]), 'application/octet-stream');
    const webp = await owner.get('/api/owner/journey/media/changelog/x/raw.webp');
    expect(webp.status).toBe(200);
    expect(webp.headers['content-type']).toBe('image/webp');
    expect(webp.headers['x-content-type-options']).toBe('nosniff');
    const bin = await owner.get('/api/owner/journey/media/changelog/x/raw.bin');
    expect(bin.headers['content-type']).toBe('application/octet-stream');
    expect((await owner.get('/api/owner/journey/media/changelog/x/missing.png')).status).toBe(404);
    expect((await (await as(w.student)).get('/api/owner/journey/media/changelog/x/raw.webp')).status).toBe(403);
  });
});

describe('journey CMS: team and contributors', () => {
  async function member(name: string, slug: string, order = 0) {
    return TeamMember.create({ name, slug, roles: [{ role: 'Developer', fromSprint: 0 }], order });
  }

  it('lists and updates team members', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const m1 = await member('Mariam Adel', 'mariam', 1);
    await member('Omar Said', 'omar', 0);
    const team = await owner.get('/api/owner/journey/team');
    expect(team.status).toBe(200);
    expect(team.body.map((m: { slug: string }) => m.slug)).toEqual(['omar', 'mariam']);

    const r = await owner.patch(`/api/owner/journey/team/${m1.id}`).send({ name: 'Mariam A.', githubUsername: 'mariam-a', roles: [{ role: 'Scrum Master', fromSprint: 2 }] });
    expect(r.status).toBe(200);
    expect(r.body.find((m: { id: string }) => m.id === m1.id)).toMatchObject({ name: 'Mariam A.', githubUsername: 'mariam-a', roles: [{ role: 'Scrum Master', fromSprint: 2 }] });
    expect((await TeamMember.findById(m1._id).lean())?.name).toBe('Mariam A.');

    expect((await owner.patch(`/api/owner/journey/team/${m1.id}`).send({ name: 'M', roles: [] })).status).toBe(400);
    expect((await owner.patch(`/api/owner/journey/team/${MISSING_ID}`).send({ name: 'Nobody', roles: [{ role: 'Tester', fromSprint: 1 }] })).status).toBe(404);
  });

  it('credits verified contributors and rejects unknown members', async () => {
    const w = await world();
    const owner = await as(w.owner);
    const m = await member('Youssef Nabil', 'youssef');
    const entry = await newEntry(owner);
    const r = await owner.put(`/api/owner/journey/entries/${entry.id}/contributors`).send({ contributors: [{ memberId: m.id, contribution: 'OAuth flow' }] });
    expect(r.status).toBe(200);
    expect(r.body.contributors).toEqual([expect.objectContaining({ memberId: m.id, name: 'Youssef Nabil', contribution: 'OAuth flow' })]);
    expect(r.body.contributors[0].verifiedAt).toBeTruthy();
    const stored = await ChangelogEntry.findById(entry.id).lean();
    expect(stored?.contributors?.[0]?.verifiedBy?.toString()).toBe(w.owner.id);

    const unknown = await owner.put(`/api/owner/journey/entries/${entry.id}/contributors`).send({ contributors: [{ memberId: MISSING_ID }] });
    expect(unknown.status).toBe(400);
    expect(unknown.body.error.message).toBe('Unknown team member.');
    expect((await owner.put(`/api/owner/journey/entries/${entry.id}/contributors`).send({})).status).toBe(400);
  });
});
