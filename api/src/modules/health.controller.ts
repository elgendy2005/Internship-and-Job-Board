import { Controller, Get, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import mongoose from 'mongoose';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Liveness and database readiness (used by Docker health checks)' })
  async health(@Res({ passthrough: true }) res: Response): Promise<{ status: 'ok' | 'degraded'; database: 'up' | 'down'; uptimeSeconds: number }> {
    let up = mongoose.connection.readyState === 1;
    if (up) {
      try {
        await mongoose.connection.db!.admin().ping();
      } catch {
        up = false;
      }
    }
    res.status(up ? 200 : 503);
    return { status: up ? 'ok' : 'degraded', database: up ? 'up' : 'down', uptimeSeconds: Math.round(process.uptime()) };
  }
}
