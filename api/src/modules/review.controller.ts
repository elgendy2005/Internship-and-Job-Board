import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { reviewDecisionSchema, type CareerOfficeStats, type CareerOfficeView, type InternshipView, type Page } from '@ijb/shared';
import type { Request } from 'express';
import {
  getCareerOfficeStats,
  getInternshipForReview,
  getOwnCareerOffice,
  listPendingInternships,
  listReviewedInternships,
  reviewInternship,
} from '@ijb/api/domain';
import { ZodBody } from '../http/docs';
import { ctxOf, Roles } from '../http/guards';
import { num, oneOf } from './public.controller';

/**
 * Posting review (IJB-11, IJB-15). A Career Office admin only ever sees postings addressed
 * to their own office; the Owner sees all of them.
 */
@ApiTags('review')
@Controller('review')
@Roles('CAREER_OFFICE', 'OWNER')
export class ReviewController {
  @Get('office')
  office(@Req() req: Request): Promise<CareerOfficeView | null> {
    return getOwnCareerOffice(ctxOf(req));
  }

  @Get('stats')
  stats(@Req() req: Request): Promise<CareerOfficeStats> {
    return getCareerOfficeStats(ctxOf(req));
  }

  @Get('pending')
  @ApiOperation({ summary: 'Pending postings, oldest first' })
  pending(@Req() req: Request, @Query('page') page?: string): Promise<Page<InternshipView>> {
    return listPendingInternships(ctxOf(req), { page: num(page) });
  }

  @Get('history')
  history(@Req() req: Request, @Query('status') status?: string, @Query('page') page?: string): Promise<Page<InternshipView>> {
    return listReviewedInternships(ctxOf(req), { status: oneOf(status, ['APPROVED', 'REJECTED'] as const), page: num(page) });
  }

  @Get(':id')
  internship(@Req() req: Request, @Param('id') id: string): Promise<InternshipView> {
    return getInternshipForReview(ctxOf(req), id);
  }

  @Post(':id/decision')
  @ZodBody(reviewDecisionSchema, 'internshipId is taken from the path')
  @ApiOperation({ summary: 'Approve, or reject with a reason of at least 10 characters. Only PENDING postings can be decided.' })
  decide(@Req() req: Request, @Param('id') id: string, @Body() body: Record<string, unknown>): Promise<InternshipView> {
    return reviewInternship(ctxOf(req), { ...(body ?? {}), internshipId: id });
  }
}
