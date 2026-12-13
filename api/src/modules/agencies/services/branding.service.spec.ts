// eslint-disable-next-line @typescript-eslint/no-require-imports -- CommonJS module; esModuleInterop is off
import sharp = require('sharp');
import { BrandingService } from './branding.service';

const org = (over: Record<string, unknown> = {}) => ({
    id: 'org-1',
    name: 'Acme Tours',
    app_name: null,
    brand_color: '#0f766e',
    logo_path: null,
    custom_domain: 'trips.acme.com',
    website: null,
    support_phone: null,
    review_url: null,
    ...over,
});

const make = (row: ReturnType<typeof org> | null) => {
    const prisma = { organization: { findUnique: jest.fn().mockResolvedValue(row) } };
    const cache = { wrap: jest.fn((_k: string, _ttl: number, fn: () => unknown) => fn()) };
    const gcs = { getSignedUrlForPath: jest.fn() };
    return { svc: new BrandingService(prisma as never, {} as never, gcs as never, cache as never), prisma };
};

describe('BrandingService custom-domain app', () => {
    it('builds the manifest from the branding, matching the host case- and port-insensitively', async () => {
        const { svc, prisma } = make(org({ app_name: 'Acme Greece Trips' }));
        const m = await svc.manifest('Trips.Acme.com:443');
        expect(prisma.organization.findUnique).toHaveBeenCalledWith({ where: { custom_domain: 'trips.acme.com' } });
        expect(m).toMatchObject({
            name: 'Acme Greece Trips',
            short_name: 'Acme Greece',
            start_url: 'https://trips.acme.com/',
            scope: 'https://trips.acme.com/',
            theme_color: '#0f766e',
            display: 'standalone',
        });
        expect(m!.icons.map((i) => i.sizes)).toEqual(['192x192', '512x512']);
        expect(m!.icons[0].src).toMatch(/^icon\?host=trips\.acme\.com&size=192&v=[0-9a-f]{10}$/);
    });

    it('is null for hosts no agency uses', async () => {
        expect(await make(null).svc.manifest('nope.example')).toBeNull();
        expect(await make(null).svc.icon('nope.example', 512)).toBeNull();
    });

    it('draws the initial on the brand colour when there is no logo, at 192, 512 or 1024 px', async () => {
        const { svc } = make(org());
        const big = await svc.icon('trips.acme.com', 999);
        const small = await svc.icon('trips.acme.com', 100);
        const store = await svc.icon('trips.acme.com', 4096);
        expect((await sharp(big!).metadata()).width).toBe(1024);
        expect((await sharp((await svc.icon('trips.acme.com', 512))!).metadata()).width).toBe(512);
        expect((await sharp(store!).metadata()).width).toBe(1024);
        expect((await sharp(small!).metadata()).width).toBe(192);
        const { data } = await sharp(big!).raw().toBuffer({ resolveWithObject: true });
        expect([data[0], data[1], data[2]]).toEqual([0x0f, 0x76, 0x6e]); // corner = brand colour
    });

    it('changes the icon version when the logo changes', async () => {
        const a = (await make(org()).svc.manifest('trips.acme.com'))!.icons[0].src;
        const b = (await make(org({ logo_path: 'branding/org-1/logo.png' })).svc.manifest('trips.acme.com'))!.icons[0].src;
        expect(a).not.toEqual(b);
        expect(b).not.toContain('branding');
    });

    it('lets registered custom domains through CORS (https; http only outside production), cached', async () => {
        const { svc, prisma } = make(org());
        expect(await svc.isCustomDomainOrigin('https://trips.acme.com')).toBe(true);
        expect(await svc.isCustomDomainOrigin('https://trips.acme.com')).toBe(true);
        expect(prisma.organization.findUnique).toHaveBeenCalledTimes(1);
        expect(await svc.isCustomDomainOrigin('not a url')).toBe(false);
        expect(await svc.isCustomDomainOrigin('ftp://trips.acme.com')).toBe(false);
        const env = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            expect(await make(org()).svc.isCustomDomainOrigin('http://trips.acme.com')).toBe(false);
        } finally {
            process.env.NODE_ENV = env;
        }
        expect(await make(null).svc.isCustomDomainOrigin('https://evil.example')).toBe(false);
    });
});
