import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { RolesGuard } from '@/shared/guards/roles.guard';
import { Roles } from '@/shared/decorators/roles.decorator';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { AdminService } from './admin.service';
import { JobsQuerySchema, type JobsQueryType, SummariesQuerySchema, type SummariesQueryType, UsageQuerySchema, type UsageQueryType } from './dto/admin-query.schema';
import { SummaryActionDto } from './dto/summary-action.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@UseGuards(JwtGuard, RolesGuard)
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
    constructor(private readonly admin: AdminService) {}

    @Get('integrations')
    @ApiOperation({ summary: 'Integration health: status, last success, error rate, p95' })
    integrations() {
        return this.admin.integrations();
    }

    @Get('usage')
    @ApiOperation({ summary: 'Daily calls by API/SKU, tokens, cache hit rates, Q&A and feature aggregates' })
    usage(@Query(new ZodValidationPipe(UsageQuerySchema)) q: UsageQueryType) {
        return this.admin.usageStats(q);
    }

    @Get('jobs')
    jobs(@Query(new ZodValidationPipe(JobsQuerySchema)) q: JobsQueryType) {
        return this.admin.jobsList(q);
    }

    @Post('jobs/:id/retry')
    @HttpCode(200)
    retry(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.admin.retryJob(adminId, id);
    }

    @Get('summaries')
    summaries(@Query(new ZodValidationPipe(SummariesQuerySchema)) q: SummariesQueryType) {
        return this.admin.summaries(q);
    }

    @Post('places/:id/summary/regenerate')
    @HttpCode(200)
    regenerate(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) placeId: string, @Body() dto: SummaryActionDto) {
        return this.admin.regenerate(adminId, placeId, dto);
    }

    @Delete('places/:id/summary')
    deleteSummary(@CurrentUser('id') adminId: string, @Param('id', ParseUUIDPipe) placeId: string, @Body() dto: SummaryActionDto) {
        return this.admin.deleteSummary(adminId, placeId, dto);
    }
}
