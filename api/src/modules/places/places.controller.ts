import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors, BadRequestException } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerHour, PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { ZodValidationPipe } from '@/shared/pipes/zod.validation.pipe';
import { Limits } from '@/shared/config/limits/limits.config';
import { openSse } from '@/shared/utils/sse/sse.utils';
import {
    AutocompleteQuerySchema,
    type AutocompleteQueryType,
    NearbyQuerySchema,
    type NearbyQueryType,
    PhotoQuerySchema,
    type PhotoQueryType,
    PlaceDetailsQuerySchema,
    type PlaceDetailsQueryType,
    SearchQuerySchema,
    type SearchQueryType,
    SummaryQuerySchema,
    type SummaryQueryType,
} from './dto/places-query.schema';
import { LookupAddressDto, ResolvePlaceDto } from './dto/resolve-place.dto';
import { IdentifyPlaceDto } from './dto/identify-place.dto';
import { NearbyService } from './services/nearby.service';
import { PlaceDetailsService } from './services/place-details.service';
import { PlaceSearchService } from './services/place-search.service';
import { SummariesService } from './services/summaries.service';
import { IdentifyService } from './services/identify.service';
import { PlacePhotosService } from './services/place-photos.service';
import type { PlaceCategory } from 'generated/prisma';

@ApiTags('Places')
@Controller('places')
export class PlacesController {
    constructor(
        private readonly nearbyService: NearbyService,
        private readonly detailsService: PlaceDetailsService,
        private readonly searchService: PlaceSearchService,
        private readonly summaries: SummariesService,
        private readonly identifyService: IdentifyService,
        private readonly photos: PlacePhotosService,
    ) {}

    @Get('nearby')
    @ApiBearerAuth()
    @UseGuards(JwtGuard)
    @PerMinute(Limits.rateLimits.nearbyPerMinute)
    @ApiOperation({ summary: 'Merged, deduplicated sights around a point' })
    nearby(@Query(new ZodValidationPipe(NearbyQuerySchema)) q: NearbyQueryType) {
        return this.nearbyService.nearby({
            center: { lat: q.lat, lng: q.lng },
            radiusM: q.radius,
            categories: q.categories as PlaceCategory[],
            sort: q.sort,
            language: q.lang,
            boostIndoor: q.boost_indoor,
            limit: q.limit,
            cursor: q.cursor,
        });
    }

    @Get('search')
    @ApiBearerAuth()
    @UseGuards(JwtGuard)
    @PerMinute(Limits.rateLimits.searchPerMinute)
    @ApiOperation({ summary: 'Text search biased to the map area' })
    search(@Query(new ZodValidationPipe(SearchQuerySchema)) q: SearchQueryType) {
        return this.searchService.search(q.q, q.lang, q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : undefined);
    }

    @Get('autocomplete')
    @ApiBearerAuth()
    @UseGuards(JwtGuard)
    @PerMinute(Limits.rateLimits.autocompletePerMinute)
    autocomplete(@Query(new ZodValidationPipe(AutocompleteQuerySchema)) q: AutocompleteQueryType) {
        return this.searchService.autocomplete(q.input, q.lang, q.session_token, q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : undefined);
    }

    @Post('resolve')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(JwtGuard)
    @PerMinute(30)
    @ApiOperation({ summary: 'Resolve an autocomplete suggestion to an internal place' })
    resolve(@Body() dto: ResolvePlaceDto) {
        return this.searchService.resolveGooglePlace(dto.google_place_id, dto.lang ?? 'en');
    }

    @Post('address')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(JwtGuard)
    @PerMinute(30)
    @ApiOperation({ summary: 'Name, address and coordinates of an autocomplete suggestion (forms: itinerary, partner places)' })
    address(@Body() dto: LookupAddressDto) {
        return this.searchService.lookupAddress(dto.google_place_id, dto.lang ?? 'en', !!dto.local);
    }

    @Post('identify')
    @HttpCode(200)
    @ApiBearerAuth()
    @UseGuards(JwtGuard)
    @PerHour(Limits.rateLimits.identifyPerHour)
    @ApiConsumes('multipart/form-data')
    @UseInterceptors(FileInterceptor('photo', { limits: { fileSize: Limits.identify.maxUploadBytes, files: 1 } }))
    @ApiOperation({ summary: '"What\'s this?" photo lookup. The photo is never stored.' })
    identify(@UploadedFile() file: { buffer: Buffer; mimetype: string; size: number } | undefined, @Body() dto: IdentifyPlaceDto) {
        if (!file) throw new BadRequestException('A photo is required');
        return this.identifyService.identify({
            image: file.buffer,
            mimeType: file.mimetype,
            location: { lat: dto.lat, lng: dto.lng },
            heading: dto.heading,
            accuracy: dto.accuracy,
            language: dto.lang ?? 'en',
        });
    }

    @Get(':id')
    @ApiBearerAuth()
    @UseGuards(JwtGuard)
    @PerMinute(Limits.rateLimits.detailsPerMinute)
    @ApiOperation({ summary: 'Place details merged from all sources' })
    details(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') userId: string, @Query(new ZodValidationPipe(PlaceDetailsQuerySchema)) q: PlaceDetailsQueryType) {
        return this.detailsService.details(id, userId, q.lang, q.lat != null && q.lng != null ? { lat: q.lat, lng: q.lng } : undefined);
    }

    @Get(':id/summary')
    @ApiBearerAuth()
    @UseGuards(JwtGuard)
    @PerMinute(Limits.rateLimits.summaryPerMinute)
    @ApiOperation({ summary: 'AI summary (cached). With stream=true, first generation streams as Server-Sent Events.' })
    async summary(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser('id') userId: string,
        @Query(new ZodValidationPipe(SummaryQuerySchema)) q: SummaryQueryType,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        if (!q.stream) {
            return res.json(await this.summaries.getOrGenerate(id, q.lang, q.length, { userId }));
        }
        const sse = openSse(req, res);
        try {
            const result = await this.summaries.getOrGenerate(id, q.lang, q.length, {
                userId,
                onDelta: (t) => sse.send('delta', { text: t }),
                onStatus: (s) => sse.send('status', { status: s }),
            });
            sse.send('done', result);
        } catch (e) {
            sse.send('error', { message: (e as Error).message ?? 'Summary failed' });
        } finally {
            sse.close();
        }
    }

    @Get(':id/photos/:ref')
    @ApiOperation({ summary: 'Signed photo proxy (no auth header needed; links expire)' })
    async photo(@Param('id', ParseUUIDPipe) id: string, @Param('ref') ref: string, @Query(new ZodValidationPipe(PhotoQuerySchema)) q: PhotoQueryType, @Res() res: Response) {
        const photo = await this.photos.photo(id, ref, q.w, q.exp, q.sig);
        res.setHeader('Content-Type', photo.contentType);
        res.setHeader('Cache-Control', 'private, max-age=86400');
        res.send(photo.body);
    }
}
