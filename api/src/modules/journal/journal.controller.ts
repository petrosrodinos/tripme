import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { Limits } from '@/shared/config/limits/limits.config';
import { JournalService } from './journal.service';
import { UpdateUserPlaceDto, UploadJournalPhotoDto } from './dto/update-user-place.dto';
import { JournalQuerySchema, type JournalQueryType, RecapQuerySchema, type RecapQueryType } from './dto/journal-query.schema';

@ApiTags('Journal')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('me')
export class JournalController {
    constructor(private readonly journal: JournalService) {}

    @Patch('places/:placeId')
    @ApiOperation({ summary: 'Note, visited state and visited date for a place' })
    update(@CurrentUser('id') userId: string, @Param('placeId', ParseUUIDPipe) placeId: string, @Body() dto: UpdateUserPlaceDto) {
        return this.journal.updateUserPlace(userId, placeId, dto);
    }

    @Get('places/:placeId/photos')
    photos(@CurrentUser('id') userId: string, @Param('placeId', ParseUUIDPipe) placeId: string) {
        return this.journal.listPhotos(userId, placeId);
    }

    @Post('places/:placeId/photos')
    @PerMinute(30)
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: Limits.journal.maxUploadBytes, files: 1 } }))
    @ApiOperation({ summary: 'Add a journal photo (max 10 per place; location metadata is stripped)' })
    upload(
        @CurrentUser('id') userId: string,
        @Param('placeId', ParseUUIDPipe) placeId: string,
        @UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined,
        @Body() dto: UploadJournalPhotoDto,
    ) {
        if (!file) throw new BadRequestException('A photo is required');
        return this.journal.uploadPhoto(userId, placeId, file, dto.caption, dto.taken_at);
    }

    @Delete('places/:placeId/photos/:photoId')
    deletePhoto(@CurrentUser('id') userId: string, @Param('placeId', ParseUUIDPipe) placeId: string, @Param('photoId', ParseUUIDPipe) photoId: string) {
        return this.journal.deletePhoto(userId, placeId, photoId);
    }

    @Get('journal')
    @ApiOperation({ summary: 'Visited places timeline with notes, photos and stats' })
    list(@CurrentUser('id') userId: string, @Query(new ZodValidationPipe(JournalQuerySchema)) q: JournalQueryType) {
        return this.journal.journal(userId, q);
    }

    @Get('journal/map')
    @ApiOperation({ summary: 'All visited places for the visited map' })
    map(@CurrentUser('id') userId: string) {
        return this.journal.visitedMap(userId);
    }

    @Get('journal/recap')
    @PerMinute(20)
    recap(@CurrentUser('id') userId: string, @Query(new ZodValidationPipe(RecapQuerySchema)) q: RecapQueryType) {
        return this.journal.recap(userId, q);
    }

    @Get('journal/export.csv')
    async csv(@CurrentUser('id') userId: string, @Res() res: Response) {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="tripme-visited.csv"');
        res.send(await this.journal.exportCsv(userId));
    }

    @Get('journal/export.gpx')
    async gpx(@CurrentUser('id') userId: string, @Res() res: Response) {
        res.setHeader('Content-Type', 'application/gpx+xml; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="tripme-visited.gpx"');
        res.send(await this.journal.exportGpx(userId));
    }
}
