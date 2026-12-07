import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  APPLICATION_STATUSES,
  applySchema,
  type ActivityItem,
  type ApplicationStatus,
  type ApplicationView,
  type CareerOfficeOption,
  type InternshipSearchResult,
  type InternshipView,
  type InternshipViewerState,
  type MyApplicationsPage,
  type NamedOption,
  type OwnProfile,
  type Page,
  type PublicStats,
  type StudentStats,
} from '@ijb/shared';
import type { Request } from 'express';
import {
  applyToInternship,
  getActivity,
  getInternshipViewerState,
  getMyApplication,
  getOwnProfile,
  getPublicInternship,
  getPublicStats,
  getStudentStats,
  getViewerStates,
  listActiveCareerOffices,
  listActiveCompanyNames,
  listFeaturedInternships,
  listMyApplications,
  listSavedInternships,
  saveInternship,
  searchInternships,
  unsaveInternship,
  updateOwnProfile,
} from '@ijb/api/domain';
import { ZodBody } from '../http/docs';
import { ctxOf, Roles } from '../http/guards';

export const num = (v: unknown) => (typeof v === 'string' && /^\d{1,6}$/.test(v) ? Number(v) : undefined);
export const str = (v: unknown, max = 120) => (typeof v === 'string' && v.length > 0 ? v.slice(0, max) : undefined);
export const oneOf = <T extends string>(v: unknown, values: readonly T[]) => (values as readonly unknown[]).includes(v) ? (v as T) : undefined;

/** Anything anyone may read: approved postings, public counts and the option lists used by filters. */
@ApiTags('public')
@Controller()
export class PublicController {
  @Get('internships')
  @ApiOperation({ summary: 'Search approved internships (IJB-8, IJB-9)' })
  @ApiQuery({ name: 'q', required: false })
  @ApiQuery({ name: 'location', required: false })
  @ApiQuery({ name: 'type', required: false })
  @ApiQuery({ name: 'arrangement', required: false })
  @ApiQuery({ name: 'company', required: false })
  @ApiQuery({ name: 'skills', required: false, description: 'Comma separated' })
  @ApiQuery({ name: 'sort', required: false, enum: ['newest', 'deadline', 'title'] })
  @ApiQuery({ name: 'page', required: false })
  search(@Query() query: Record<string, string | string[] | undefined>): Promise<InternshipSearchResult> {
    return searchInternships(query);
  }

  @Get('internships/featured')
  @ApiOperation({ summary: 'Recently approved postings that are still open' })
  featured(@Query('limit') limit?: string): Promise<InternshipView[]> {
    return listFeaturedInternships(Math.min(num(limit) ?? 6, 12));
  }

  @Get('internships/:id')
  @ApiOperation({ summary: 'One approved internship (IJB-10). Pending or rejected postings are 404.' })
  internship(@Param('id') id: string): Promise<InternshipView> {
    return getPublicInternship(id);
  }

  @Get('internships/:id/viewer')
  @ApiOperation({ summary: "The caller's application and bookmark for this posting (empty when not a student)" })
  viewer(@Param('id') id: string, @Req() req: Request): Promise<InternshipViewerState> {
    return getInternshipViewerState(ctxOf(req), id);
  }

  @Get('stats/public')
  @ApiOperation({ summary: 'Live platform numbers for the landing page' })
  stats(): Promise<PublicStats> {
    return getPublicStats();
  }

  @Get('companies/active')
  @ApiOperation({ summary: 'Active company names (search filter)' })
  companies(): Promise<NamedOption[]> {
    return listActiveCompanyNames();
  }

  @Get('career-offices/active')
  @ApiOperation({ summary: 'Active career offices (recruiters choose the reviewing office)' })
  offices(): Promise<CareerOfficeOption[]> {
    return listActiveCareerOffices();
  }
}

/** Anything about the signed-in user themselves. Every query is scoped to the caller by the domain layer. */
@ApiTags('me')
@Controller('me')
export class MeController {
  @Get('profile')
  profile(@Req() req: Request): Promise<OwnProfile> {
    return getOwnProfile(ctxOf(req));
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Update name, headline and default CV link. Role and email can never be changed here.' })
  updateProfile(@Req() req: Request, @Body() body: unknown): Promise<OwnProfile> {
    return updateOwnProfile(ctxOf(req), body);
  }

  @Get('activity')
  @ApiOperation({ summary: "Recent events relevant to the caller's role" })
  activity(@Req() req: Request): Promise<ActivityItem[]> {
    return getActivity(ctxOf(req));
  }

  @Get('internship-states')
  @ApiOperation({ summary: 'Applied/saved state for up to 100 postings (comma separated ids). Empty unless the caller is a student.' })
  internshipStates(@Req() req: Request, @Query('ids') ids?: string): Promise<Record<string, InternshipViewerState>> {
    return getViewerStates(ctxOf(req), (ids ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  }

  @Get('stats')
  @Roles('STUDENT')
  studentStats(@Req() req: Request): Promise<StudentStats> {
    return getStudentStats(ctxOf(req));
  }

  @Get('applications')
  @Roles('STUDENT')
  @ApiOperation({ summary: 'My applications with per-status counts (IJB-22)' })
  applications(@Req() req: Request, @Query('status') status?: string, @Query('page') page?: string): Promise<MyApplicationsPage> {
    return listMyApplications(ctxOf(req), { status: oneOf<ApplicationStatus>(status, APPLICATION_STATUSES), page: num(page) });
  }

  @Get('applications/:id')
  @Roles('STUDENT')
  application(@Req() req: Request, @Param('id') id: string): Promise<ApplicationView> {
    return getMyApplication(ctxOf(req), id);
  }

  @Get('saved')
  @Roles('STUDENT')
  saved(@Req() req: Request, @Query('page') page?: string): Promise<Page<InternshipView>> {
    return listSavedInternships(ctxOf(req), { page: num(page) });
  }

  @Put('saved/:internshipId')
  @HttpCode(204)
  @Roles('STUDENT')
  save(@Req() req: Request, @Param('internshipId') id: string): Promise<void> {
    return saveInternship(ctxOf(req), id);
  }

  @Delete('saved/:internshipId')
  @HttpCode(204)
  @Roles('STUDENT')
  unsave(@Req() req: Request, @Param('internshipId') id: string): Promise<void> {
    return unsaveInternship(ctxOf(req), id);
  }
}

@ApiTags('applications')
@Controller('applications')
export class ApplicationsController {
  @Post()
  @Roles('STUDENT')
  @ZodBody(applySchema)
  @ApiOperation({ summary: 'Apply with a CV link (IJB-19). Duplicates are 409 (IJB-20); closed deadlines are rejected (IJB-21).' })
  apply(@Req() req: Request, @Body() body: unknown): Promise<ApplicationView> {
    return applyToInternship(ctxOf(req), body);
  }
}
