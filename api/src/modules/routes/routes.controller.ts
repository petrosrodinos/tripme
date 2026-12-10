import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { Limits } from '@/shared/config/limits/limits.config';
import { ComputeRouteDto, RoutePoisDto, SaveRouteDto, UpdateRouteDto } from './dto/route.dto';
import { RoutesQuerySchema, type RoutesQueryType } from './dto/routes-query.schema';
import { RoutesService } from './services/routes.service';
import { RoutePoisService } from './services/route-pois.service';
import { ScheduleService } from './services/schedule.service';

@ApiTags('Routes')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('routes')
export class RoutesController {
    constructor(
        private readonly routes: RoutesService,
        private readonly poisService: RoutePoisService,
        private readonly schedules: ScheduleService,
    ) {}

    @Post('compute')
    @HttpCode(200)
    @PerMinute(30)
    @ApiOperation({ summary: 'Compute a route (+ alternatives) for origin / destination / stops / mode' })
    compute(@Body() dto: ComputeRouteDto) {
        return this.routes.compute(dto);
    }

    @Post('pois')
    @HttpCode(200)
    @PerMinute(Limits.rateLimits.nearbyPerMinute)
    @ApiOperation({ summary: 'POIs along a polyline within a corridor' })
    pois(@Body() dto: RoutePoisDto) {
        return this.poisService.pois(dto);
    }

    @Post('schedule')
    @HttpCode(200)
    @PerMinute(Limits.rateLimits.schedulePerMinute)
    @ApiOperation({ summary: 'Arrival / leave times and opening-hours status per stop' })
    schedule(@Body() dto: ComputeRouteDto) {
        return this.schedules.schedule({ ...dto, stops: dto.stops ?? [] });
    }

    @Post('schedule/fix')
    @HttpCode(200)
    @PerMinute(Limits.rateLimits.schedulePerMinute)
    @ApiOperation({ summary: 'Suggested fix: new stop order, departure time, or stop to remove' })
    fix(@Body() dto: ComputeRouteDto) {
        return this.schedules.fix({ ...dto, stops: dto.stops ?? [] });
    }

    @Get()
    list(@CurrentUser('id') userId: string, @Query(new ZodValidationPipe(RoutesQuerySchema)) q: RoutesQueryType) {
        return this.routes.list(userId, q);
    }

    @Post()
    create(@CurrentUser('id') userId: string, @Body() dto: SaveRouteDto) {
        return this.routes.create(userId, dto);
    }

    @Get(':id')
    get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.routes.get(userId, id);
    }

    @Patch(':id')
    update(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRouteDto) {
        return this.routes.update(userId, id, dto);
    }

    @Delete(':id')
    remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.routes.remove(userId, id);
    }
}
