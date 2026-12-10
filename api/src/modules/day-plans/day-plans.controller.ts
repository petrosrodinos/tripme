import { Body, Controller, HttpCode, Logger, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerHourAndDay, PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { Limits } from '@/shared/config/limits/limits.config';
import { openSse } from '@/shared/utils/sse/sse.utils';
import { DayPlansService } from './day-plans.service';
import { AlternativeStopDto, DayPlanDto } from './dto/day-plan.dto';

@ApiTags('Day plans')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('day-plans')
export class DayPlansController {
    private readonly logger = new Logger(DayPlansController.name);
    constructor(private readonly plans: DayPlansService) {}

    @Post()
    @PerHourAndDay(Limits.dayPlan.perHour, Limits.dayPlan.perDay)
    @ApiOperation({ summary: 'Generate a day plan; streams progress events, then the plan (SSE)' })
    async generate(@CurrentUser('id') userId: string, @Body() dto: DayPlanDto, @Req() req: Request, @Res() res: Response) {
        this.plans.assertAvailable();
        const sse = openSse(req, res);
        try {
            for await (const e of this.plans.generate(userId, dto, sse.signal)) sse.send(e.event, e.data);
        } catch (e) {
            const err = e as { response?: { message?: string | string[]; code?: string }; message?: string };
            const message = Array.isArray(err.response?.message) ? err.response!.message.join(', ') : err.response?.message;
            if (!message) this.logger.error(`Day plan failed: ${err.message ?? String(e)}`, (e as Error)?.stack);
            sse.send('error', { message: message ?? 'We couldn’t build a plan right now. Try again.', code: err.response?.code });
        } finally {
            sse.close();
        }
    }

    @Post('alternative')
    @HttpCode(200)
    @PerMinute(20)
    @ApiOperation({ summary: '"Suggest another" for one stop of a draft plan' })
    alternative(@CurrentUser('id') userId: string, @Body() dto: AlternativeStopDto) {
        return this.plans.alternative(userId, dto);
    }
}
