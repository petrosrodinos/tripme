import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS module; esModuleInterop is off
import sharp = require('sharp');
import { Prisma, type Organization } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { GcsService } from '@/integrations/storage/gcs/services/gcs.service';
import { GcsFolders } from '@/integrations/storage/gcs/config/gcs-folders.config';
import { ErrorCodes } from '@/shared/config/error-codes';
import { Limits } from '@/shared/config/limits/limits.config';
import { CacheService } from '@/shared/services/cache/cache.service';
import { AgenciesService } from './agencies.service';
import { CustomDomainService, DomainStatuses } from './custom-domain.service';
import type { UpdateBrandingDto } from '../dto/workspace.dto';
import type { AgencyBranding } from '../interfaces/workspace.interface';

const LOGO_MIME = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];

/** White-label (spec §12.9): the agency's name, colour and logo for its travellers, and its own domain. */
/** The app's own default background / theme colour (matches the PWA manifest). */
const DEFAULT_THEME = '#faf9f5';
/** TripMe's accent, used for an icon when the agency picked no colour. */
const DEFAULT_BRAND = '#a9583e';

const cleanHost = (host: string) => host.trim().toLowerCase().replace(/:\d+$/, '').slice(0, 253);
const escapeXml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Black or white, whichever reads better on the colour (WCAG relative luminance). */
const readableOn = (hex: string) => {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
    if (!m) return '#ffffff';
    const [r, g, b] = m.slice(1).map((x) => {
        const c = parseInt(x, 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return (l + 0.05) / 0.05 > 1.05 / (l + 0.05) ? '#000000' : '#ffffff';
};

@Injectable()
export class BrandingService {
    private readonly logger = new Logger(BrandingService.name);
    /** CORS answers per custom-domain host. */
    private readonly origins = new Map<string, { ok: boolean; until: number }>();
    /** Built app icons (custom domains), keyed by logo, colour, name and size. */
    private readonly icons = new Map<string, Buffer>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly agencies: AgenciesService,
        private readonly gcs: GcsService,
        private readonly cache: CacheService,
        private readonly domains: CustomDomainService,
    ) {}

    async get(userId: string, orgId: string) {
        await this.agencies.assertStaff(orgId, userId);
        return this.of(await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } }));
    }

    async update(userId: string, orgId: string, dto: UpdateBrandingDto) {
        await this.agencies.assertOwner(orgId, userId);
        const before = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
        const domain = dto.custom_domain === undefined ? undefined : dto.custom_domain ? cleanHost(dto.custom_domain) : null;
        const domainChanged = domain !== undefined && domain !== before.custom_domain;
        if (domainChanged && domain && this.domains.isApex(domain))
            throw new BadRequestException({ message: `Use a subdomain such as trips.${domain}, not the bare domain`, code: ErrorCodes.Agencies.DOMAIN_NOT_SUBDOMAIN });
        try {
            const org = await this.prisma.$transaction(async (tx) => {
                if (domainChanged && domain) {
                    const holder = await tx.organization.findUnique({ where: { custom_domain: domain } });
                    if (holder && holder.id !== orgId) {
                        // Taken by an agency that proved it owns it; an unproven claim never served anything and
                        // must not block the real owner (the TXT record decides).
                        if (holder.custom_domain_verified_at) throw new ConflictException({ message: 'Another agency already uses this domain', code: ErrorCodes.Agencies.DOMAIN_TAKEN });
                        await tx.organization.update({ where: { id: holder.id }, data: this.domainReset(null) });
                        this.logger.warn(`Custom domain ${domain} moved from unverified agency ${holder.id} to ${orgId}`);
                    }
                }
                return tx.organization.update({
                    where: { id: orgId },
                    data: {
                        app_name: dto.app_name,
                        brand_color: dto.brand_color?.toLowerCase() ?? dto.brand_color,
                        website: dto.website,
                        support_phone: dto.support_phone,
                        review_url: dto.review_url,
                        ...(domainChanged ? this.domainReset(domain ?? null) : {}),
                    },
                });
            });
            if (domainChanged) {
                if (before.custom_domain) {
                    this.origins.delete(before.custom_domain);
                    void this.domains.disconnect(before.custom_domain);
                }
                // Look at once: the records may already be in place.
                if (domain) void this.domains.check(orgId).catch(() => undefined);
            }
            return this.of(org);
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                throw new ConflictException({ message: 'Another agency already uses this domain', code: ErrorCodes.Agencies.DOMAIN_TAKEN });
            }
            throw e;
        }
    }

    /** A new (or no) custom domain: a new ownership token, and verification starts over. */
    private domainReset(domain: string | null) {
        return {
            custom_domain: domain,
            custom_domain_status: domain ? DomainStatuses.PENDING : DomainStatuses.NONE,
            custom_domain_token: domain ? this.domains.newToken() : null,
            custom_domain_set_at: domain ? new Date() : null,
            custom_domain_checked_at: null,
            custom_domain_verified_at: null,
            custom_domain_check: Prisma.DbNull,
        };
    }

    /** The custom domain's setup: DNS records to add and where verification stands. */
    async domain(userId: string, orgId: string) {
        await this.agencies.assertStaff(orgId, userId);
        return this.domains.view(await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } }));
    }

    /** "Check now" (the API also polls by itself). */
    async checkDomain(userId: string, orgId: string) {
        await this.agencies.assertOwner(orgId, userId);
        const org = await this.domains.check(orgId);
        if (org.custom_domain) this.origins.delete(org.custom_domain);
        return this.domains.view(org);
    }

    /** The agency serving this host: only once its domain is verified (ownership + DNS). */
    private byVerifiedHost(host: string) {
        return host ? this.prisma.organization.findFirst({ where: { custom_domain: host, custom_domain_verified_at: { not: null } } }) : Promise.resolve(null);
    }

    /** Logo: re-encoded to a 512 px PNG (SVG is rasterised), stored privately and served by signed URL. */
    async uploadLogo(userId: string, orgId: string, file: { buffer: Buffer; mimetype: string; size: number }) {
        await this.agencies.assertOwner(orgId, userId);
        if (!LOGO_MIME.includes(file.mimetype)) throw new BadRequestException('Use a PNG, JPEG, WebP or SVG image');
        if (file.size > Limits.agency.maxLogoBytes) throw new BadRequestException('The logo can be at most 2 MB');
        let image: Buffer;
        try {
            image = await sharp(file.buffer, { failOn: 'error' }).resize({ width: 512, height: 512, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
        } catch {
            throw new BadRequestException('The image could not be read');
        }
        const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
        const uploaded = await this.gcs.uploadImageFromBuffer(image, `logo-${Date.now()}.png`, 'image/png', `${GcsFolders.branding}/${orgId}`);
        const updated = await this.prisma.organization.update({ where: { id: orgId }, data: { logo_path: uploaded.path } });
        if (org.logo_path) void this.gcs.deleteImage({ filename: org.logo_path }).catch(() => undefined);
        return this.of(updated);
    }

    async removeLogo(userId: string, orgId: string) {
        await this.agencies.assertOwner(orgId, userId);
        const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
        const updated = await this.prisma.organization.update({ where: { id: orgId }, data: { logo_path: null } });
        if (org.logo_path) void this.gcs.deleteImage({ filename: org.logo_path }).catch(() => undefined);
        return this.of(updated);
    }

    /**
     * CORS: is this browser origin an agency's custom domain? Then the app served there may call the API,
     * with no config change per agency. HTTPS only in production. Answers are cached for a few minutes.
     */
    async isCustomDomainOrigin(origin: string): Promise<boolean> {
        let url: URL;
        try {
            url = new URL(origin);
        } catch {
            return false;
        }
        if (url.protocol !== 'https:' && (process.env.NODE_ENV === 'production' || url.protocol !== 'http:')) return false;
        const host = cleanHost(url.hostname);
        const hit = this.origins.get(host);
        if (hit && hit.until > Date.now()) return hit.ok;
        const ok = !!(await this.byVerifiedHost(host).catch(() => null));
        if (this.origins.size > 1000) this.origins.clear();
        this.origins.set(host, { ok, until: Date.now() + Limits.agency.customDomainCorsCacheMs });
        return ok;
    }

    /** Public: the agency serving the app on this host (custom domain), or null. */
    async byHost(host: string): Promise<AgencyBranding | null> {
        const org = await this.byVerifiedHost(cleanHost(host));
        return org ? this.of(org) : null;
    }

    /**
     * Public: the web app manifest for an agency's custom domain, so "Add to home screen" installs
     * "Acme Tours" with its colour and logo. Null when no agency serves this host.
     * Icon URLs are relative: they resolve against this manifest's URL (the API).
     */
    async manifest(host: string) {
        const clean = cleanHost(host);
        const org = await this.byVerifiedHost(clean);
        if (!org) return null;
        const name = org.app_name ?? org.name;
        const color = org.brand_color ?? DEFAULT_THEME;
        // Changes when the logo, colour or name does, so installed apps fetch the new icon (no storage path leaks).
        const version = createHash('sha1')
            .update(`${org.logo_path ?? ''}|${color}|${name}`)
            .digest('hex')
            .slice(0, 10);
        const icon = (size: number) => ({
            src: `icon?host=${encodeURIComponent(clean)}&size=${size}&v=${version}`,
            sizes: `${size}x${size}`,
            type: 'image/png',
            purpose: 'any',
        });
        return {
            id: `https://${clean}/`,
            name,
            short_name: name.length > 12 ? name.slice(0, 12).trim() : name,
            description: `${name} — your trip in one app`,
            start_url: `https://${clean}/`,
            scope: `https://${clean}/`,
            display: 'standalone',
            orientation: 'portrait',
            background_color: DEFAULT_THEME,
            theme_color: color,
            icons: [icon(192), icon(512)],
        };
    }

    /**
     * Public: the custom domain's app icon as a square PNG (192, 512 or 1024 px): the logo centred on white, or the
     * agency's initial on its colour when there is no logo. Cached in memory per logo and size.
     */
    async icon(host: string, size: number): Promise<Buffer | null> {
        const clean = cleanHost(host);
        const org = await this.byVerifiedHost(clean);
        if (!org) return null;
        // 192 / 512 for the web manifest; 1024 for native store icons (scripts/native-brand.mjs).
        const px = size <= 192 ? 192 : size <= 512 ? 512 : 1024;
        const color = org.brand_color ?? DEFAULT_BRAND;
        const key = `${org.id}:${org.logo_path ?? 'none'}:${color}:${org.app_name ?? org.name}:${px}`;
        const hit = this.icons.get(key);
        if (hit) return hit;
        let png: Buffer | null = null;
        if (org.logo_path) {
            try {
                const url = await this.logoUrl(org.logo_path);
                const res = url ? await fetch(url, { signal: AbortSignal.timeout(8000) }) : null;
                if (res?.ok) {
                    const logo = await sharp(Buffer.from(await res.arrayBuffer()))
                        .resize({ width: Math.round(px * 0.8), height: Math.round(px * 0.8), fit: 'inside' })
                        .png()
                        .toBuffer();
                    png = await sharp({ create: { width: px, height: px, channels: 4, background: '#ffffff' } })
                        .composite([{ input: logo, gravity: 'center' }])
                        .png()
                        .toBuffer();
                }
            } catch (e) {
                this.logger.warn(`Could not build the app icon from the logo: ${(e as Error).message}`);
            }
        }
        if (!png) {
            const letter = escapeXml((org.app_name ?? org.name).trim().charAt(0).toUpperCase() || 'T');
            const fg = readableOn(color);
            const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}"><rect width="100%" height="100%" fill="${color}"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${Math.round(px * 0.5)}" fill="${fg}">${letter}</text></svg>`;
            png = await sharp(Buffer.from(svg)).png().toBuffer();
        }
        if (this.icons.size > 200) this.icons.clear();
        this.icons.set(key, png);
        return png;
    }

    async of(org: Organization): Promise<AgencyBranding> {
        return {
            organization_id: org.id,
            name: org.name,
            app_name: org.app_name,
            brand_color: org.brand_color,
            logo_url: org.logo_path ? await this.logoUrl(org.logo_path) : null,
            custom_domain: org.custom_domain,
            website: org.website,
            support_phone: org.support_phone,
            review_url: org.review_url,
        };
    }

    private async logoUrl(path: string): Promise<string | null> {
        const minutes = Limits.agency.logoUrlMinutes;
        try {
            return await this.cache.wrap(`signed:${path}`, (minutes - 24 * 60) * 60_000, () => this.gcs.getSignedUrlForPath(path, minutes));
        } catch (e) {
            this.logger.warn(`Could not sign the logo URL: ${(e as Error).message}`);
            return null;
        }
    }
}
