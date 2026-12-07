import { Body, Controller, Get, Param, Patch, Post, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  APPLICATION_STATUSES,
  INTERNSHIP_STATUSES,
  LABELS,
  makeInternshipSchema,
  statusUpdateSchema,
  type ApplicationStatus,
  type ApplicationView,
  type InternshipStatus,
  type InternshipView,
  type OwnCompany,
  type Page,
  type RecruiterStats,
} from '@ijb/shared';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  createInternship,
  getCompanyApplication,
  getCompanyInternship,
  getOwnCompany,
  getRecruiterStats,
  listCompanyApplications,
  listCompanyInternships,
  setInternshipOpen,
  updateApplicationStatus,
  updateInternship,
} from '@ijb/api/domain';
import { allPages, sendCsv } from '../http/csv';
import { ZodBody } from '../http/docs';
import { ctxOf, Roles } from '../http/guards';
import { num, oneOf, str } from './public.controller';

const internshipDoc = makeInternshipSchema({ now: new Date(), timeZone: 'UTC' });

/** Recruiter workspace. Every query is additionally scoped to the recruiter's own company (no IDOR). */
@ApiTags('recruiter')
@Controller('recruiter')
@Roles('RECRUITER')
export class RecruiterController {
  @Get('company')
  company(@Req() req: Request): Promise<OwnCompany> {
    return getOwnCompany(ctxOf(req));
  }

  @Get('stats')
  stats(@Req() req: Request): Promise<RecruiterStats> {
    return getRecruiterStats(ctxOf(req));
  }

  @Get('internships')
  internships(@Req() req: Request, @Query('status') status?: string, @Query('page') page?: string): Promise<Page<InternshipView>> {
    return listCompanyInternships(ctxOf(req), { status: oneOf<InternshipStatus>(status, INTERNSHIP_STATUSES), page: num(page) });
  }

  @Post('internships')
  @ZodBody(internshipDoc)
  @ApiOperation({ summary: 'Create a posting (IJB-6, IJB-7). It always starts PENDING, whatever is sent.' })
  create(@Req() req: Request, @Body() body: unknown): Promise<InternshipView> {
    return createInternship(ctxOf(req), body);
  }

  @Get('internships/:id')
  internship(@Req() req: Request, @Param('id') id: string): Promise<InternshipView> {
    return getCompanyInternship(ctxOf(req), id);
  }

  @Patch('internships/:id')
  @ZodBody(internshipDoc)
  @ApiOperation({ summary: 'Edit a posting. Editing an approved or rejected posting sends it back to review.' })
  update(@Req() req: Request, @Param('id') id: string, @Body() body: unknown): Promise<InternshipView> {
    return updateInternship(ctxOf(req), id, body);
  }

  @Patch('internships/:id/open')
  @ZodBody(z.object({ isOpen: z.boolean() }))
  async setOpen(@Req() req: Request, @Param('id') id: string, @Body() body: { isOpen?: unknown }): Promise<{ ok: true }> {
    await setInternshipOpen(ctxOf(req), id, body?.isOpen === true);
    return { ok: true };
  }

  @Get('applications')
  @ApiOperation({ summary: "Applicants to this company's postings (IJB-23). Add format=csv to export." })
  async applications(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Query('internshipId') internshipId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('format') format?: string,
  ): Promise<Page<ApplicationView> | void> {
    const opts = { internshipId: str(internshipId, 24), status: oneOf<ApplicationStatus>(status, APPLICATION_STATUSES) };
    if (format !== 'csv') return listCompanyApplications(ctxOf(req), { ...opts, page: num(page) });
    const rows = await allPages((p) => listCompanyApplications(ctxOf(req), { ...opts, page: p }));
    sendCsv(
      res,
      `applicants-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Student', 'University', 'Internship', 'Status', 'Applied at', 'CV link'],
      rows.map((a) => [a.student?.name ?? '', a.student?.university ?? '', a.internship.title, LABELS.applicationStatus[a.status], a.appliedAt, a.cvUrl]),
    );
  }

  @Get('applications/:id')
  application(@Req() req: Request, @Param('id') id: string): Promise<ApplicationView> {
    return getCompanyApplication(ctxOf(req), id);
  }

  @Post('applications/:id/status')
  @ZodBody(statusUpdateSchema.omit({ applicationId: true }))
  @ApiOperation({ summary: 'Move an application along the workflow (IJB-24, IJB-25). Invalid transitions are rejected.' })
  status(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>): Promise<ApplicationView> {
    return updateApplicationStatus(ctxOf(req), { ...(body ?? {}), applicationId: id });
  }
}
