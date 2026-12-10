import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import type { PlaceThumbnail } from '../interfaces/places.interface';

const DAY_S = 86_400;

/**
 * Signs photo proxy URLs so `<img>` tags can load them without an Authorization header while the
 * proxy can't be used by anyone else. Expiry is aligned to day boundaries so URLs stay cacheable.
 */
@Injectable()
export class PhotoUrlService {
    constructor(private readonly config: ConfigService) {}

    private sign(placeId: string, ref: string, width: number, exp: number) {
        return createHmac('sha256', `${this.config.get('JWT_SECRET')}:photos`)
            .update(`${placeId}|${ref}|${width}|${exp}`)
            .digest('base64url')
            .slice(0, 32);
    }

    /** Relative API path (client prefixes the API base URL). */
    googlePhotoPath(placeId: string, ref: string, width = 400): string {
        const exp = (Math.floor(Date.now() / 1000 / DAY_S) + 2) * DAY_S;
        return `/places/${placeId}/photos/${encodeURIComponent(ref)}?w=${width}&exp=${exp}&sig=${this.sign(placeId, ref, width, exp)}`;
    }

    verify(placeId: string, ref: string, width: number, exp: number, sig: string): boolean {
        if (!exp || exp * 1000 < Date.now() || !sig) return false;
        const expected = Buffer.from(this.sign(placeId, ref, width, exp));
        const given = Buffer.from(sig);
        return expected.length === given.length && timingSafeEqual(expected, given);
    }

    thumbnailUrl(placeId: string, thumb: PlaceThumbnail, width = 200): string | null {
        if (!thumb) return null;
        return thumb.kind === 'google' ? this.googlePhotoPath(placeId, thumb.ref, width) : thumb.url;
    }

    /** List-item snapshots store "gref:<ref>" for Google photos (signed on read) or a plain URL. */
    snapshotToUrl(placeId: string, snapshot: string | null, width = 200): string | null {
        if (!snapshot) return null;
        if (snapshot.startsWith('gref:')) return this.googlePhotoPath(placeId, snapshot.slice(5), width);
        return snapshot;
    }

    thumbnailToSnapshot(thumb: PlaceThumbnail): string | null {
        if (!thumb) return null;
        return thumb.kind === 'google' ? `gref:${thumb.ref}` : thumb.url;
    }
}
