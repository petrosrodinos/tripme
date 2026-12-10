import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { OfflinePacksService } from './offline-packs.service';
import { CreateOfflinePackDto, OfflinePackSourceDto } from './dto/offline-pack.dto';
import { PackDataQuerySchema, type PackDataQueryType } from './dto/pack-data-query.schema';

@ApiTags('Offline packs')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('offline-packs')
export class OfflinePacksController {
    constructor(private readonly packs: OfflinePacksService) {}

    @Post('preview')
    @HttpCode(200)
    @PerMinute(10)
    @ApiOperation({ summary: 'Place count and estimated size for an area, list or route' })
    preview(@CurrentUser('id') userId: string, @Body() dto: OfflinePackSourceDto) {
        return this.packs.preview(userId, dto);
    }

    @Get()
    list(@CurrentUser('id') userId: string) {
        return this.packs.list(userId);
    }

    @Post()
    @ApiOperation({ summary: 'Create a pack (built by a background job)' })
    create(@CurrentUser('id') userId: string, @Body() dto: CreateOfflinePackDto) {
        return this.packs.create(userId, dto);
    }

    @Get(':id')
    get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.packs.get(userId, id);
    }

    @Post(':id/refresh')
    @HttpCode(200)
    @ApiOperation({ summary: 'Update: rebuild the pack with fresh content' })
    refresh(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.packs.refresh(userId, id);
    }

    @Get(':id/data')
    @ApiOperation({ summary: 'Pack content in pages for download' })
    data(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Query(new ZodValidationPipe(PackDataQuerySchema)) q: PackDataQueryType) {
        return this.packs.data(userId, id, q.cursor ?? 0);
    }

    @Delete(':id')
    remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.packs.remove(userId, id);
    }
}
