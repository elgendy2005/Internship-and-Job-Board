import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, Res, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  APPLICATION_STATUSES,
  INTERNSHIP_STATUSES,
  LABELS,
  ORG_STATUSES,
  PUBLISH_STATES,
  ROLES,
  USER_STATUSES,
  authorizedEmailSchema,
  careerOfficeSchema,
  changelogEntrySchema,
  companySchema,
  notFound,
  settingsSchema,
  userAdminUpdateSchema,
  type ApplicationStatus,
  type ApplicationView,
  type AuditLogView,
  type CareerOfficeDetail,
  type CareerOfficeListItem,
  type CareerOfficeView,
  type ChangelogEntryView,
  type CompanyDetail,
  type CompanyListItem,
  type CompanyView,
  type InternshipStatus,
  type InternshipView,
  type NamedOption,
  type OrgStatus,
  type Page,
  type PlatformOverview,
  type PlatformSettingsView,
  type PublishState,
  type Role,
  type TeamMemberView,
  type UserDetail,
  type UserStatus,
  type UserView,
} from '@ijb/shared';
import type { Request, Response } from 'express';
import {
  authorizeCareerOfficeEmail,
  authorizeCompanyEmail,
  changeUserRole,
  createCareerOffice,
  createCompany,
  createEntry,
  getApplicationAsOwner,
  getCareerOfficeDetail,
  getCompanyDetail,
  getEntryForEdit,
  getInternshipAsOwner,
  getPlatformOverview,
  getSettings,
  getUserDetail,
  listAllApplications,
  listAllEntries,
  listAllInternships,
  listAuditLogs,
  listCareerOffices,
  listCompanies,
  listCompanyOptions,
  listTeamMembers,
  listUsers,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_ENTRY,
  removeEntryImage,
  reorderEntryImages,
  revokeCareerOfficeEmail,
  revokeCompanyEmail,
  setCareerOfficeStatus,
  setCompanyStatus,
  setEntryContributors,
  setEntryPublishState,
  setUserStatus,
  updateCareerOffice,
  updateCompany,
  updateEntry,
  updateEntryImage,
  updateSettings,
  updateTeamMember,
  uploadEntryImages,
} from '@ijb/api/domain';
import { getStorage } from '@ijb/api/storage';
import { allPages, sendCsv } from '../http/csv';
import { ZodBody } from '../http/docs';
import { ctxOf, Roles } from '../http/guards';
import { keyParam, mimeFor } from './journey.controller';
import { num, oneOf, str } from './public.controller';

const today = () => new Date().toISOString().slice(0, 10);

/** Owner (super admin) console. Every route is OWNER-only, and the domain layer checks again. */
@ApiTags('owner')
@Controller('owner')
@Roles('OWNER')
export class OwnerController {
  @Get('overview')
  @ApiOperation({ summary: 'Platform KPIs, 30-day trend and recent activity, computed live' })
  overview(@Req() req: Request): Promise<PlatformOverview> {
    return getPlatformOverview(ctxOf(req));
  }

  // ---- users -------------------------------------------------------------------------------
  @Get('users')
  async users(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Query('q') q?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('format') format?: string,
  ): Promise<Page<UserView> | void> {
    const opts = { q: str(q, 80), role: oneOf<Role>(role, ROLES), status: oneOf<UserStatus>(status, USER_STATUSES) };
    if (format !== 'csv') return listUsers(ctxOf(req), { ...opts, page: num(page) });
    const rows = await allPages((p) => listUsers(ctxOf(req), { ...opts, page: p }));
    sendCsv(
      res,
      `users-${today()}.csv`,
      ['Name', 'Email', 'Role', 'Status', 'University', 'Company', 'Career office', 'Joined', 'Last sign-in'],
      rows.map((u) => [u.name, u.email, LABELS.role[u.role], u.status, u.university ?? '', u.company?.name ?? '', u.careerOffice?.name ?? '', u.createdAt ?? '', u.lastLoginAt ?? '']),
    );
  }

  @Get('users/:id')
  user(@Req() req: Request, @Param('id') id: string): Promise<UserDetail> {
    return getUserDetail(ctxOf(req), id);
  }

  @Patch('users/:id/role')
  @ZodBody(userAdminUpdateSchema, 'userId is taken from the path')
  @ApiOperation({ summary: 'Grant a role. The Owner cannot change their own role.' })
  role(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>): Promise<UserView> {
    return changeUserRole(ctxOf(req), { ...(body ?? {}), userId: id });
  }

  @Patch('users/:id/status')
  @ApiOperation({ summary: 'Suspend or reactivate. Suspension signs the user out everywhere immediately.' })
  status(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>): Promise<UserView> {
    return setUserStatus(ctxOf(req), { ...(body ?? {}), userId: id });
  }

  // ---- companies ---------------------------------------------------------------------------
  @Get('companies')
  companies(@Req() req: Request, @Query('q') q?: string, @Query('status') status?: string, @Query('page') page?: string): Promise<Page<CompanyListItem>> {
    return listCompanies(ctxOf(req), { q: str(q, 80), status: oneOf<OrgStatus>(status, ORG_STATUSES), page: num(page) });
  }

  @Get('companies/options')
  companyOptions(@Req() req: Request): Promise<NamedOption[]> {
    return listCompanyOptions(ctxOf(req));
  }

  @Post('companies')
  @ZodBody(companySchema)
  createCompany(@Req() req: Request, @Body() body: unknown): Promise<CompanyView> {
    return createCompany(ctxOf(req), body);
  }

  @Get('companies/:id')
  company(@Req() req: Request, @Param('id') id: string): Promise<CompanyDetail> {
    return getCompanyDetail(ctxOf(req), id);
  }

  @Patch('companies/:id')
  @ZodBody(companySchema)
  updateCompany(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<CompanyView> {
    return updateCompany(ctxOf(req), id, body);
  }

  @Patch('companies/:id/status')
  companyStatus(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>): Promise<CompanyView> {
    return setCompanyStatus(ctxOf(req), { ...(body ?? {}), id });
  }

  @Post('companies/:id/emails')
  @ZodBody(authorizedEmailSchema)
  @ApiOperation({ summary: 'Authorize a recruiter email. Effective at that person’s next sign-in with a verified email.' })
  async addCompanyEmail(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<{ ok: true }> {
    await authorizeCompanyEmail(ctxOf(req), id, body);
    return { ok: true };
  }

  @Post('companies/:id/emails/revoke')
  @ZodBody(authorizedEmailSchema)
  async revokeCompanyEmail(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<{ ok: true }> {
    await revokeCompanyEmail(ctxOf(req), id, body);
    return { ok: true };
  }

  // ---- career offices ----------------------------------------------------------------------
  @Get('career-offices')
  offices(@Req() req: Request, @Query('q') q?: string, @Query('status') status?: string, @Query('page') page?: string): Promise<Page<CareerOfficeListItem>> {
    return listCareerOffices(ctxOf(req), { q: str(q, 80), status: oneOf<OrgStatus>(status, ORG_STATUSES), page: num(page) });
  }

  @Post('career-offices')
  @ZodBody(careerOfficeSchema)
  createOffice(@Req() req: Request, @Body() body: unknown): Promise<CareerOfficeView> {
    return createCareerOffice(ctxOf(req), body);
  }

  @Get('career-offices/:id')
  office(@Req() req: Request, @Param('id') id: string): Promise<CareerOfficeDetail> {
    return getCareerOfficeDetail(ctxOf(req), id);
  }

  @Patch('career-offices/:id')
  @ZodBody(careerOfficeSchema)
  updateOffice(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<CareerOfficeView> {
    return updateCareerOffice(ctxOf(req), id, body);
  }

  @Patch('career-offices/:id/status')
  officeStatus(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>): Promise<CareerOfficeView> {
    return setCareerOfficeStatus(ctxOf(req), { ...(body ?? {}), id });
  }

  @Post('career-offices/:id/emails')
  @ZodBody(authorizedEmailSchema)
  async addOfficeEmail(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<{ ok: true }> {
    await authorizeCareerOfficeEmail(ctxOf(req), id, body);
    return { ok: true };
  }

  @Post('career-offices/:id/emails/revoke')
  @ZodBody(authorizedEmailSchema)
  async revokeOfficeEmail(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<{ ok: true }> {
    await revokeCareerOfficeEmail(ctxOf(req), id, body);
    return { ok: true };
  }

  // ---- internships & applications ----------------------------------------------------------
  @Get('internships')
  internships(
    @Req() req: Request,
    @Query('status') status?: string,
    @Query('companyId') companyId?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
  ): Promise<Page<InternshipView>> {
    return listAllInternships(ctxOf(req), {
      status: oneOf<InternshipStatus>(status, INTERNSHIP_STATUSES),
      companyId: str(companyId, 24),
      q: str(q, 80),
      page: num(page),
    });
  }

  @Get('internships/:id')
  internship(@Req() req: Request, @Param('id') id: string): Promise<InternshipView> {
    return getInternshipAsOwner(ctxOf(req), id);
  }

  @Get('applications')
  async applications(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Query('companyId') companyId?: string,
    @Query('internshipId') internshipId?: string,
    @Query('student') student?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('format') format?: string,
  ): Promise<Page<ApplicationView> | void> {
    const opts = {
      companyId: str(companyId, 24),
      internshipId: str(internshipId, 24),
      student: str(student, 80),
      status: oneOf<ApplicationStatus>(status, APPLICATION_STATUSES),
    };
    if (format !== 'csv') return listAllApplications(ctxOf(req), { ...opts, page: num(page) });
    const rows = await allPages((p) => listAllApplications(ctxOf(req), { ...opts, page: p }));
    sendCsv(
      res,
      `applications-${today()}.csv`,
      ['Student', 'Email', 'University', 'Company', 'Internship', 'Status', 'Applied at', 'Last update', 'CV link'],
      rows.map((a) => [
        a.student?.name ?? '',
        a.student?.email ?? '',
        a.student?.university ?? '',
        a.company.name,
        a.internship.title,
        LABELS.applicationStatus[a.status],
        a.appliedAt,
        a.updatedAt,
        a.cvUrl,
      ]),
    );
  }

  @Get('applications/:id')
  application(@Req() req: Request, @Param('id') id: string): Promise<ApplicationView> {
    return getApplicationAsOwner(ctxOf(req), id);
  }

  // ---- audit & settings --------------------------------------------------------------------
  @Get('audit')
  audit(@Req() req: Request, @Query('action') action?: string, @Query('q') q?: string, @Query('page') page?: string): Promise<Page<AuditLogView>> {
    return listAuditLogs(ctxOf(req), { action: str(action, 60), q: str(q, 80), page: num(page) });
  }

  @Get('settings')
  settings(): Promise<PlatformSettingsView> {
    return getSettings();
  }

  @Put('settings')
  @ZodBody(settingsSchema)
  updateSettings(@Req() req: Request, @Body() body: unknown): Promise<PlatformSettingsView> {
    return updateSettings(ctxOf(req), body);
  }
}

type Uploaded = { buffer: Buffer; originalname: string; size: number };

/** Multipart text field to JSON. Anything unparsable becomes an object the domain schema rejects. */
function parseJson(raw: string | undefined): unknown {
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    return { invalid: true };
  }
}

/** The Development Journey CMS (Owner only): chapters, screenshots, pairs, contributors and the team. */
@ApiTags('owner: journey CMS')
@Controller('owner/journey')
@Roles('OWNER')
export class OwnerJourneyController {
  @Get('entries')
  entries(@Req() req: Request, @Query('publishState') state?: string): Promise<ChangelogEntryView[]> {
    return listAllEntries(ctxOf(req), { publishState: oneOf<PublishState>(state, PUBLISH_STATES) });
  }

  @Post('entries')
  @ZodBody(changelogEntrySchema)
  create(@Req() req: Request, @Body() body: unknown): Promise<ChangelogEntryView> {
    return createEntry(ctxOf(req), body);
  }

  @Get('entries/:id')
  entry(@Req() req: Request, @Param('id') id: string): Promise<ChangelogEntryView> {
    return getEntryForEdit(ctxOf(req), id);
  }

  @Patch('entries/:id')
  @ZodBody(changelogEntrySchema)
  update(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<ChangelogEntryView> {
    return updateEntry(ctxOf(req), id, body);
  }

  @Patch('entries/:id/publish-state')
  @ApiOperation({ summary: 'draft → published → archived. Only published chapters (and their images) are public.' })
  publish(@Req() req: Request, @Param('id') id: string, @Body() body: { publishState?: unknown }): Promise<ChangelogEntryView> {
    return setEntryPublishState(ctxOf(req), id, body?.publishState);
  }

  @Post('entries/:id/images')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload screenshots (png/jpeg/webp, verified by content and re-encoded). Field "files"; optional "meta" JSON.' })
  @UseInterceptors(FilesInterceptor('files', MAX_IMAGES_PER_ENTRY, { limits: { fileSize: MAX_IMAGE_BYTES, files: MAX_IMAGES_PER_ENTRY } }))
  upload(
    @Req() req: Request,
    @Param('id') id: string,
    @UploadedFiles() files: Uploaded[] | undefined,
    @Body('meta') meta?: string,
  ): Promise<ChangelogEntryView> {
    const parsedMeta = parseJson(meta);
    return uploadEntryImages(
      ctxOf(req),
      id,
      (files ?? []).map((f) => ({ buffer: f.buffer, filename: f.originalname.slice(0, 200) })),
      parsedMeta,
    );
  }

  @Patch('entries/:id/images/:imageId')
  updateImage(@Req() req: Request, @Param('id') id: string, @Param('imageId') imageId: string, @Body() body: unknown): Promise<ChangelogEntryView> {
    return updateEntryImage(ctxOf(req), id, imageId, body);
  }

  @Put('entries/:id/images/order')
  reorder(@Req() req: Request, @Param('id') id: string, @Body() body: { ids?: unknown }): Promise<ChangelogEntryView> {
    return reorderEntryImages(ctxOf(req), id, body?.ids);
  }

  @Delete('entries/:id/images/:imageId')
  remove(@Req() req: Request, @Param('id') id: string, @Param('imageId') imageId: string): Promise<ChangelogEntryView> {
    return removeEntryImage(ctxOf(req), id, imageId);
  }

  @Put('entries/:id/contributors')
  @ApiOperation({ summary: 'Assign verified contributors. Nobody is credited until the Owner does this.' })
  contributors(@Req() req: Request, @Param('id') id: string, @Body() body: { contributors?: unknown }): Promise<ChangelogEntryView> {
    return setEntryContributors(ctxOf(req), id, body?.contributors);
  }

  @Get('team')
  team(): Promise<TeamMemberView[]> {
    return listTeamMembers();
  }

  @Patch('team/:id')
  @HttpCode(200)
  updateTeam(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<unknown> {
    return updateTeamMember(ctxOf(req), id, body);
  }

  @Get('media/*key')
  @ApiOperation({ summary: 'Owner preview of any uploaded screenshot, including drafts' })
  async media(@Param('key') raw: unknown, @Res() res: Response): Promise<void> {
    const key = keyParam(raw);
    const body = await getStorage().get(key).catch(() => null);
    if (!body) throw notFound();
    res.set({ 'Content-Type': mimeFor(key), 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' });
    res.send(body);
  }
}
