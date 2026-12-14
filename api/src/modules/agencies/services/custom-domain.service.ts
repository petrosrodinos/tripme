import { randomBytes } from 'node:crypto';
import { promises as dns } from 'node:dns';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma, type Organization } from 'generated/prisma';
import { PrismaService } from '@/core/databases/prisma/prisma.service';
import { Limits } from '@/shared/config/limits/limits.config';

/**
 * Custom domains (spec §12.9). An agency enters trips.acme.com and adds two DNS records:
 *  - CNAME trips → the app's host (or an A record for a bare domain): routes the domain to the app;
 *  - TXT _tripme.trips → tripme-verify=<token>: proves the agency owns it (no one can claim another's domain).
 * The API polls DNS (public resolvers), connects the domain to the web host when Vercel is configured, then
 * probes HTTPS. pending → connecting (DNS verified; certificate on its way) → active.
 */
export const DomainStatuses = { NONE: 'none', PENDING: 'pending', CONNECTING: 'connecting', ACTIVE: 'active' } as const;
export type DomainStatus = (typeof DomainStatuses)[keyof typeof DomainStatuses];

export interface DnsRecord {
    type: 'CNAME' | 'TXT';
    /** As most DNS providers ask for it: relative to the registered domain ("trips", "_tripme.trips", "@"). */
    name: string;
    /** Full host name. */
    host: string;
    value: string;
    purpose: 'routing' | 'ownership' | 'host';
}

interface DomainCheck {
    ownership: boolean;
    routing: boolean;
    https: boolean;
    found: { cname: string[]; a: string[]; txt: string[] };
    problems: string[];
    /** Extra records the web host asks for (e.g. Vercel's own TXT when the domain was used elsewhere). */
    host_records: DnsRecord[];
}

export interface CustomDomainView {
    domain: string | null;
    status: DomainStatus;
    records: DnsRecord[];
    ownership: boolean;
    routing: boolean;
    https: boolean;
    problems: string[];
    checked_at: Date | null;
    verified_at: Date | null;
    /** When the API looks again by itself. */
    next_check_at: Date | null;
}

const TXT_PREFIX = '_tripme';
const TXT_VALUE = (token: string) => `tripme-verify=${token}`;
/** Second-level labels under a country TLD (acme.co.uk, acme.com.gr): the registered domain has 3 labels. */
const SLD = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'or', 'ne', 'gr', 'ltd', 'plc']);

/** acme.com for trips.acme.com (and acme.co.uk for trips.acme.co.uk). */
export const registeredDomain = (domain: string) => {
    const labels = domain.split('.');
    const n = labels.length >= 3 && labels[labels.length - 1].length === 2 && SLD.has(labels[labels.length - 2]) ? 3 : 2;
    return labels.slice(-n).join('.');
};
const relativeName = (host: string, domain: string) => {
    const root = registeredDomain(domain);
    return host === root ? '@' : host.endsWith(`.${root}`) ? host.slice(0, -(root.length + 1)) : host;
};
const clean = (h: string) => h.toLowerCase().replace(/\.$/, '');
/** DNS answers that mean "no such record" (as opposed to a lookup that failed). */
const NO_RECORD = new Set(['ENODATA', 'ENOTFOUND', 'NXDOMAIN', 'ENONAME']);

class TransientDnsError extends Error {}

@Injectable()
export class CustomDomainService {
    private readonly logger = new Logger(CustomDomainService.name);
    private readonly resolver = new dns.Resolver({ timeout: 4000, tries: 2 });
    private running = false;

    constructor(
        private readonly prisma: PrismaService,
        private readonly config: ConfigService,
    ) {
        // Public resolvers: the answer the world sees, not a stale local cache.
        this.resolver.setServers(['1.1.1.1', '8.8.8.8']);
    }

    /** Where the CNAME points: the web app's host (Vercel: cname.vercel-dns.com). */
    get cnameTarget() {
        return clean(this.config.get<string>('CUSTOM_DOMAIN_CNAME_TARGET') || 'cname.vercel-dns.com');
    }

    private get vercel() {
        const token = this.config.get<string>('VERCEL_TOKEN');
        const project = this.config.get<string>('VERCEL_PROJECT_ID');
        if (!token || !project) return null;
        const team = this.config.get<string>('VERCEL_TEAM_ID');
        return { token, project, query: team ? `?teamId=${encodeURIComponent(team)}` : '' };
    }

    newToken() {
        return randomBytes(12).toString('hex');
    }

    /** A bare domain (acme.com): not supported, agencies use a subdomain (trips.acme.com). */
    isApex(domain: string) {
        return registeredDomain(domain) === domain;
    }

    /** The records the agency adds at its DNS provider, with whatever the web host asked for. */
    records(org: Pick<Organization, 'custom_domain' | 'custom_domain_token' | 'custom_domain_check'>): DnsRecord[] {
        const domain = org.custom_domain;
        if (!domain || !org.custom_domain_token || this.isApex(domain)) return [];
        const txtHost = `${TXT_PREFIX}.${domain}`;
        const routing: DnsRecord = { type: 'CNAME', name: relativeName(domain, domain), host: domain, value: this.cnameTarget, purpose: 'routing' };
        const host = ((org.custom_domain_check as unknown as DomainCheck | null)?.host_records ?? []).filter((r) => r.host && r.value);
        return [routing, { type: 'TXT', name: relativeName(txtHost, domain), host: txtHost, value: TXT_VALUE(org.custom_domain_token), purpose: 'ownership' }, ...host];
    }

    view(org: Organization): CustomDomainView {
        const check = org.custom_domain_check as unknown as DomainCheck | null;
        return {
            domain: org.custom_domain,
            status: (org.custom_domain ? org.custom_domain_status : DomainStatuses.NONE) as DomainStatus,
            records: this.records(org),
            ownership: !!check?.ownership,
            routing: !!check?.routing,
            https: !!check?.https,
            problems: check?.problems ?? [],
            checked_at: org.custom_domain_checked_at,
            verified_at: org.custom_domain_verified_at,
            next_check_at: org.custom_domain ? new Date((org.custom_domain_checked_at?.getTime() ?? Date.now()) + this.interval(org)) : null,
        };
    }

    /** How often to look again: often right after the domain was entered, then less. */
    private interval(org: Pick<Organization, 'custom_domain_status' | 'custom_domain_set_at'>) {
        const L = Limits.agency.customDomain;
        if (org.custom_domain_status === DomainStatuses.ACTIVE) return L.activeRecheckMs;
        const age = Date.now() - (org.custom_domain_set_at?.getTime() ?? 0);
        return age < L.freshForMs ? L.freshIntervalMs : age < L.patientForMs ? L.patientIntervalMs : L.slowIntervalMs;
    }

    /** Checks the domain now and stores the result. */
    async check(orgId: string): Promise<Organization> {
        const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
        const domain = org.custom_domain;
        if (!domain || !org.custom_domain_token) return org;
        let result: DomainCheck;
        try {
            result = await this.inspect(domain, org.custom_domain_token, org.custom_domain_check as unknown as DomainCheck | null);
        } catch (e) {
            // DNS didn't answer (timeout, SERVFAIL): conclude nothing, keep what we knew, look again later.
            if (!(e instanceof TransientDnsError)) this.logger.warn(`Custom domain check failed for ${domain}: ${(e as Error).message}`);
            return this.prisma.organization.update({ where: { id: orgId }, data: { custom_domain_checked_at: new Date() } });
        }
        const verified = result.ownership && result.routing;
        const status: DomainStatus = !verified ? DomainStatuses.PENDING : result.https ? DomainStatuses.ACTIVE : DomainStatuses.CONNECTING;
        if (status !== org.custom_domain_status) this.logger.log(`Custom domain ${domain}: ${org.custom_domain_status} → ${status}`);
        // The domain may have changed while we were looking: only store the result for the same domain.
        const updated = await this.prisma.organization.updateMany({
            where: { id: orgId, custom_domain: domain },
            data: {
                custom_domain_status: status,
                custom_domain_checked_at: new Date(),
                custom_domain_verified_at: verified ? (org.custom_domain_verified_at ?? new Date()) : null,
                custom_domain_check: result as unknown as Prisma.InputJsonValue,
            },
        });
        if (!updated.count) this.logger.log(`Custom domain changed during the check of ${domain}; result dropped`);
        return this.prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    }

    private async inspect(domain: string, token: string, previous: DomainCheck | null): Promise<DomainCheck> {
        const problems: string[] = [];
        // Saved before bare domains were refused: it can't get a CNAME, so it never connects.
        if (this.isApex(domain))
            return {
                ownership: false,
                routing: false,
                https: false,
                found: { cname: [], a: [], txt: [] },
                problems: [`Bare domains aren't supported. Change it to a subdomain such as trips.${domain}.`],
                host_records: [],
            };
        const txtHost = `${TXT_PREFIX}.${domain}`;
        const [txt, cname] = await Promise.all([
            this.lookup(() => this.resolver.resolveTxt(txtHost)).then((r) => r.map((chunks) => chunks.join(''))),
            this.lookup(() => this.resolver.resolveCname(domain)).then((r) => r.map(clean)),
        ]);
        const a = cname.length ? [] : await this.lookup(() => this.resolver.resolve4(domain));

        const ownership = txt.some((v) => v.trim() === TXT_VALUE(token));
        if (!ownership) {
            problems.push(
                txt.length
                    ? `The TXT record on ${txtHost} has a different value. It must be exactly ${TXT_VALUE(token)}.`
                    : `We can't see the TXT record on ${txtHost} yet. New records usually show within an hour (rarely up to 48 hours).`,
            );
        }

        const target = this.cnameTarget;
        const vercelish = /(^|\.)vercel-dns(-\d+)?\.com$/;
        const ours = (h: string) => h === target || (vercelish.test(target) && vercelish.test(h));
        let routing = cname.some(ours);
        if (!routing) {
            if (cname.length) problems.push(`${domain} points to ${cname.join(', ')}. Change the CNAME to ${target}.`);
            else if (a.length) problems.push(`${domain} has A records (${a.join(', ')}) instead of the CNAME to ${target}. On Cloudflare, set the record to "DNS only" (grey cloud).`);
            else problems.push(`We can't see the CNAME record for ${domain} yet. Point it to ${target}.`);
        }

        // Connect the domain to the web host (Vercel): it issues the HTTPS certificate.
        let hostRecords: DnsRecord[] = previous?.host_records ?? [];
        if (ownership && this.vercel) {
            try {
                const v = await this.connectVercel(domain);
                hostRecords = v.records;
                if (!v.verified) problems.push('Our web host needs one more TXT record (below) before it serves your domain.');
                if (v.configured) routing = true;
            } catch (e) {
                this.logger.warn(`Vercel: could not connect ${domain}: ${(e as Error).message}`);
            }
        }

        let https = false;
        if (ownership && routing) {
            const live = await this.probe(domain);
            https = live === 'live';
            if (live === 'unattached') {
                // DNS reaches the web host, but the domain isn't added to the app's project there: our side, not the agency's.
                this.logger.warn(`Custom domain ${domain} reaches the web host but isn't added to the project${this.vercel ? '' : ' (VERCEL_TOKEN not set: add it in Vercel → Project → Domains)'}`);
                problems.push(`Your DNS is right. We're connecting ${domain} to the app on our side; this usually takes a few minutes. If it stays like this, contact us.`);
            } else if (!https) problems.push(`DNS is verified. ${domain} doesn't answer over HTTPS yet: the certificate is usually ready within minutes.`);
        }
        return { ownership, routing, https, found: { cname, a, txt: txt.slice(0, 10) }, problems, host_records: hostRecords };
    }

    /** A DNS answer, [] when the record doesn't exist; throws TransientDnsError when the lookup itself failed. */
    private async lookup<T>(fn: () => Promise<T[]>): Promise<T[]> {
        try {
            return await fn();
        } catch (e) {
            if (NO_RECORD.has((e as NodeJS.ErrnoException).code ?? '')) return [];
            throw new TransientDnsError((e as Error).message);
        }
    }

    /**
     * live: the app answers over HTTPS with a valid certificate. unattached: the web host answers but has no project for
     * the domain (Vercel: X-Vercel-Error DEPLOYMENT_NOT_FOUND, and no certificate). down: anything else (certificate pending).
     */
    private async probe(domain: string): Promise<'live' | 'unattached' | 'down'> {
        const hostError = (res: Response) => /DEPLOYMENT_NOT_FOUND|DOMAIN_NOT_FOUND/i.test(res.headers.get('x-vercel-error') ?? '');
        try {
            const res = await fetch(`https://${domain}/`, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
            if (hostError(res)) return 'unattached';
            return res.status < 500 ? 'live' : 'down';
        } catch {
            // No certificate yet: plain HTTP tells whether the host knows the domain at all.
            try {
                const res = await fetch(`http://${domain}/`, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
                return hostError(res) ? 'unattached' : 'down';
            } catch {
                return 'down';
            }
        }
    }

    private async vercelFetch(path: string, init: RequestInit = {}) {
        const v = this.vercel!;
        const sep = path.includes('?') ? '&' : '?';
        return fetch(`https://api.vercel.com${path}${v.query ? sep + v.query.slice(1) : ''}`, {
            ...init,
            headers: { Authorization: `Bearer ${v.token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
            signal: AbortSignal.timeout(10_000),
        });
    }

    /** Adds the domain to the Vercel project (idempotent) and reads whether Vercel considers it verified and configured. */
    private async connectVercel(domain: string): Promise<{ verified: boolean; configured: boolean; records: DnsRecord[] }> {
        const v = this.vercel!;
        const project = encodeURIComponent(v.project);
        const name = encodeURIComponent(domain);
        let res = await this.vercelFetch(`/v9/projects/${project}/domains/${name}`);
        if (res.status === 404) {
            const add = await this.vercelFetch(`/v10/projects/${project}/domains`, { method: 'POST', body: JSON.stringify({ name: domain }) });
            if (!add.ok && add.status !== 409) throw new Error(`add domain ${add.status}: ${(await add.text()).slice(0, 200)}`);
            res = await this.vercelFetch(`/v9/projects/${project}/domains/${name}`);
        }
        if (!res.ok) throw new Error(`read domain ${res.status}`);
        const d = (await res.json()) as { verified?: boolean; verification?: { type: string; domain: string; value: string }[] };
        const cfg = await this.vercelFetch(`/v6/domains/${name}/config`);
        const configured = cfg.ok ? !((await cfg.json()) as { misconfigured?: boolean }).misconfigured : false;
        const records: DnsRecord[] = (d.verification ?? [])
            .filter((r) => ['TXT', 'CNAME'].includes(r.type?.toUpperCase()))
            .map((r) => ({ type: r.type.toUpperCase() as DnsRecord['type'], name: relativeName(clean(r.domain), domain), host: clean(r.domain), value: r.value, purpose: 'host' as const }));
        return { verified: d.verified !== false, configured, records };
    }

    /** The agency changed or removed its domain: take the old one off the web host (best effort). */
    async disconnect(domain: string) {
        if (!this.vercel) return;
        try {
            const res = await this.vercelFetch(`/v9/projects/${encodeURIComponent(this.vercel.project)}/domains/${encodeURIComponent(domain)}`, { method: 'DELETE' });
            if (!res.ok && res.status !== 404) this.logger.warn(`Vercel: could not remove ${domain} (${res.status})`);
        } catch (e) {
            this.logger.warn(`Vercel: could not remove ${domain}: ${(e as Error).message}`);
        }
    }

    /** Polls every domain that is due: until it is live, then now and then (records removed, certificate lost). */
    @Cron(CronExpression.EVERY_MINUTE)
    async poll() {
        if (this.running) return;
        this.running = true;
        try {
            const orgs = await this.prisma.organization.findMany({
                where: { custom_domain: { not: null }, custom_domain_status: { not: DomainStatuses.NONE } },
                select: { id: true, custom_domain_status: true, custom_domain_set_at: true, custom_domain_checked_at: true },
                orderBy: { custom_domain_checked_at: { sort: 'asc', nulls: 'first' } },
                take: 500,
            });
            const due = orgs.filter((o) => !o.custom_domain_checked_at || Date.now() - o.custom_domain_checked_at.getTime() >= this.interval(o)).slice(0, Limits.agency.customDomain.perRun);
            for (const o of due) await this.check(o.id).catch((e) => this.logger.warn(`Custom domain check failed: ${(e as Error).message}`));
        } finally {
            this.running = false;
        }
    }
}
