import { CustomDomainService, DomainStatuses, registeredDomain } from './custom-domain.service';

const err = (code: string) => Object.assign(new Error(code), { code });

/** A service with a fake DNS: `dns` maps "TYPE host" to an answer or an error code. */
const make = (dns: Record<string, unknown>, org: Record<string, unknown> = {}, env: Record<string, string> = {}) => {
    const row = {
        id: 'org-1',
        custom_domain: 'trips.acme.com',
        custom_domain_token: 'tok123',
        custom_domain_status: 'pending',
        custom_domain_set_at: new Date(),
        custom_domain_checked_at: null,
        custom_domain_verified_at: null,
        custom_domain_check: null,
        ...org,
    };
    const prisma = {
        organization: {
            findUniqueOrThrow: jest.fn(async () => row),
            updateMany: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
                Object.assign(row, data);
                return { count: 1 };
            }),
            update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => Object.assign(row, data)),
        },
    };
    const config = { get: (k: string) => env[k] };
    const svc = new CustomDomainService(prisma as never, config as never);
    const answer = (key: string) => {
        const a = dns[key];
        if (a === undefined) return Promise.reject(err('ENODATA'));
        if (typeof a === 'string') return Promise.reject(err(a));
        return Promise.resolve(a);
    };
    const r = (svc as unknown as { resolver: Record<string, unknown> }).resolver;
    r.resolveTxt = (h: string) => answer(`TXT ${h}`);
    r.resolveCname = (h: string) => answer(`CNAME ${h}`);
    r.resolve4 = (h: string) => answer(`A ${h}`);
    const probe = jest.spyOn(svc as unknown as { probe: () => Promise<string> }, 'probe').mockResolvedValue('live');
    return { svc, row, prisma, probe };
};

describe('CustomDomainService', () => {
    it('finds the registered domain', () => {
        expect(registeredDomain('trips.acme.com')).toBe('acme.com');
        expect(registeredDomain('acme.com')).toBe('acme.com');
        expect(registeredDomain('trips.acme.co.uk')).toBe('acme.co.uk');
        expect(registeredDomain('a.b.acme.com.gr')).toBe('acme.com.gr');
    });

    it('asks for a CNAME and the ownership TXT, and nothing for a bare domain', () => {
        const { svc, row } = make({});
        const recs = svc.records(row as never);
        expect(recs).toEqual([
            { type: 'CNAME', name: 'trips', host: 'trips.acme.com', value: 'cname.vercel-dns.com', purpose: 'routing' },
            { type: 'TXT', name: '_tripme.trips', host: '_tripme.trips.acme.com', value: 'tripme-verify=tok123', purpose: 'ownership' },
        ]);
        const apex = svc.records({ ...row, custom_domain: 'acme.com' } as never);
        expect(apex).toEqual([]);
    });

    it('stays pending and says what is missing until both records are right', async () => {
        const { svc, row } = make({ 'CNAME trips.acme.com': ['other.host.'] });
        await svc.check('org-1');
        expect(row.custom_domain_status).toBe(DomainStatuses.PENDING);
        expect(row.custom_domain_verified_at).toBeNull();
        const problems = (row.custom_domain_check as unknown as { problems: string[] }).problems;
        expect(problems.join(' ')).toMatch(/TXT record on _tripme\.trips\.acme\.com/);
        expect(problems.join(' ')).toMatch(/points to other\.host\. Change the CNAME to cname\.vercel-dns\.com/);
    });

    it('verifies ownership + routing, then goes live when HTTPS answers', async () => {
        const dns = { 'TXT _tripme.trips.acme.com': [['tripme-verify=', 'tok123']], 'CNAME trips.acme.com': ['CNAME.Vercel-DNS.com.'] };
        const { svc, row, probe } = make(dns);
        probe.mockResolvedValueOnce('down');
        await svc.check('org-1');
        expect(row.custom_domain_status).toBe(DomainStatuses.CONNECTING);
        expect(row.custom_domain_verified_at).toBeInstanceOf(Date);
        await svc.check('org-1');
        expect(row.custom_domain_status).toBe(DomainStatuses.ACTIVE);
    });

    it("says it's on our side when the web host has no project for the domain (Vercel DEPLOYMENT_NOT_FOUND)", async () => {
        const dns = { 'TXT _tripme.trips.acme.com': [['tripme-verify=tok123']], 'CNAME trips.acme.com': ['cname.vercel-dns.com'] };
        const { svc, row, probe } = make(dns);
        probe.mockResolvedValueOnce('unattached');
        await svc.check('org-1');
        expect(row.custom_domain_status).toBe(DomainStatuses.CONNECTING);
        expect((row.custom_domain_check as { problems: string[] }).problems.join(' ')).toMatch(/Your DNS is right\. We're connecting trips\.acme\.com/);
    });

    it('probe: tells an unattached domain from a pending certificate', async () => {
        const { svc } = make({});
        (svc as unknown as { probe: jest.SpyInstance }).probe.mockRestore?.();
        const real = (CustomDomainService.prototype as unknown as { probe: (d: string) => Promise<string> }).probe.bind(svc);
        const res = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers });
        const fetchMock = jest.spyOn(global, 'fetch');
        fetchMock.mockRejectedValueOnce(new Error('TLS')).mockResolvedValueOnce(res(404, { 'x-vercel-error': 'DEPLOYMENT_NOT_FOUND' }));
        await expect(real('trips.acme.com')).resolves.toBe('unattached');
        fetchMock.mockRejectedValueOnce(new Error('TLS')).mockResolvedValueOnce(res(308));
        await expect(real('trips.acme.com')).resolves.toBe('down');
        fetchMock.mockResolvedValueOnce(res(200));
        await expect(real('trips.acme.com')).resolves.toBe('live');
        fetchMock.mockRestore();
    });

    it("accepts Vercel's project-specific CNAME; never verifies a bare domain, even with an A record", async () => {
        const sub = make({ 'TXT _tripme.trips.acme.com': [['tripme-verify=tok123']], 'CNAME trips.acme.com': ['d1d4fc829fe7bc7c.vercel-dns-017.com'] });
        await sub.svc.check('org-1');
        expect(sub.row.custom_domain_status).toBe(DomainStatuses.ACTIVE);
        const apex = make({ 'TXT _tripme.acme.com': [['tripme-verify=tok123']], 'A acme.com': ['76.76.21.21'] }, { custom_domain: 'acme.com' });
        await apex.svc.check('org-1');
        expect(apex.row.custom_domain_status).toBe(DomainStatuses.PENDING);
        expect(apex.row.custom_domain_verified_at).toBeNull();
        expect((apex.row.custom_domain_check as { problems: string[] }).problems[0]).toMatch(/subdomain such as trips\.acme\.com/);
    });

    it('explains Cloudflare proxying (A records where the CNAME should be)', async () => {
        const { svc, row } = make({ 'TXT _tripme.trips.acme.com': [['tripme-verify=tok123']], 'A trips.acme.com': ['104.21.1.1'] });
        await svc.check('org-1');
        expect(row.custom_domain_status).toBe(DomainStatuses.PENDING);
        expect((row.custom_domain_check as unknown as { problems: string[] }).problems.join(' ')).toMatch(/DNS only/);
    });

    it('concludes nothing when DNS does not answer (keeps a live domain live)', async () => {
        const verified = new Date('2026-12-01');
        const { svc, row } = make({ 'TXT _tripme.trips.acme.com': 'ETIMEOUT' }, { custom_domain_status: 'active', custom_domain_verified_at: verified });
        await svc.check('org-1');
        expect(row.custom_domain_status).toBe('active');
        expect(row.custom_domain_verified_at).toBe(verified);
        expect(row.custom_domain_checked_at).toBeInstanceOf(Date);
    });

    it('takes a live domain offline when its records are removed', async () => {
        const { svc, row } = make({}, { custom_domain_status: 'active', custom_domain_verified_at: new Date() });
        await svc.check('org-1');
        expect(row.custom_domain_status).toBe(DomainStatuses.PENDING);
        expect(row.custom_domain_verified_at).toBeNull();
    });

    it('polls often right after the domain is entered, then less', () => {
        const { svc } = make({});
        const at = (o: Record<string, unknown>) => (svc as unknown as { interval: (o: unknown) => number }).interval(o);
        expect(at({ custom_domain_status: 'pending', custom_domain_set_at: new Date() })).toBe(60_000);
        expect(at({ custom_domain_status: 'pending', custom_domain_set_at: new Date(Date.now() - 2 * 3600_000) })).toBe(600_000);
        expect(at({ custom_domain_status: 'pending', custom_domain_set_at: new Date(Date.now() - 5 * 86400_000) })).toBe(6 * 3600_000);
        expect(at({ custom_domain_status: 'active', custom_domain_set_at: new Date() })).toBe(6 * 3600_000);
    });
});
