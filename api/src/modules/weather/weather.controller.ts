import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { Limits } from '@/shared/config/limits/limits.config';
import { WeatherService } from './weather.service';

const WeatherQuerySchema = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });
type WeatherQueryType = z.infer<typeof WeatherQuerySchema>;

@ApiTags('Weather')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('weather')
export class WeatherController {
    constructor(private readonly weather: WeatherService) {}

    @Get()
    @PerMinute(Limits.rateLimits.weatherPerMinute)
    @ApiOperation({ summary: 'Current + 48 h hourly + 7-day daily forecast (cached per area), with rain / heat alerts' })
    async get(@Query(new ZodValidationPipe(WeatherQuerySchema)) q: WeatherQueryType) {
        const f = await this.weather.forecast({ lat: q.lat, lng: q.lng });
        return { ...f, alerts: this.weather.alerts(f) };
    }
}
