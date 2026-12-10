export const formatNumber = (n: number | null | undefined) => (n == null ? "—" : new Intl.NumberFormat().format(n));

export const formatPercent = (n: number | null | undefined) => (n == null ? "—" : `${n.toFixed(n % 1 === 0 ? 0 : 1)} %`);

export const formatMs = (n: number | null | undefined) => (!n ? "—" : n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${Math.round(n)} ms`);

export const formatBytes = (bytes: number) => {
    if (!bytes) return "—";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    const mb = bytes / (1024 * 1024);
    return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`;
};
