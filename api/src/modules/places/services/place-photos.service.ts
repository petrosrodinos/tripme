import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { GooglePlacesService } from '@/integrations/google/places/google-places.service';
import { CacheService } from '@/shared/services/cache/cache.service';
import { PhotoUrlService } from './photo-url.service';

@Injectable()
export class PlacePhotosService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly google: GooglePlacesService,
        private readonly photoUrls: PhotoUrlService,
        private readonly cache: CacheService,
    ) {}

    /** Streams a Google photo through the API (key stays server-side); URL must carry a valid signature. */
    async photo(placeId: string, ref: string, width: number, exp: number, sig: string) {
        if (!this.photoUrls.verify(placeId, ref, width, exp, sig)) throw new ForbiddenException('Invalid or expired photo link');
        const place = await this.prisma.place.findUnique({ where: { id: placeId }, select: { google_place_id: true } });
        if (!place?.google_place_id) throw new NotFoundException('Photo not found');
        // Small in-memory cache to absorb list scrolling; browsers cache via Cache-Control as well.
        const fetch = () => this.google.photo(`places/${place.google_place_id}/photos/${ref}`, width);
        return width <= 400 ? this.cache.wrap(`photo:${placeId}:${ref}:${width}`, 30 * 60_000, fetch) : fetch();
    }
}
