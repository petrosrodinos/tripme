export class HttpError extends Error {
    constructor(
        public readonly status: number,
        message: string,
        public readonly body?: unknown,
    ) {
        super(message);
    }
}

export interface FetchJsonOptions {
    method?: string;
    headers?: Record<string, string>;
    body?: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
}

function combineSignals(signals: (AbortSignal | undefined)[]): AbortSignal | undefined {
    const list = signals.filter(Boolean) as AbortSignal[];
    if (!list.length) return undefined;
    if (list.length === 1) return list[0];
    return AbortSignal.any(list);
}

export async function fetchWithTimeout(url: string, opts: FetchJsonOptions = {}): Promise<Response> {
    const signal = combineSignals([opts.signal, opts.timeoutMs ? AbortSignal.timeout(opts.timeoutMs) : undefined]);
    const res = await fetch(url, {
        method: opts.method ?? (opts.body ? 'POST' : 'GET'),
        headers: { ...(opts.body ? { 'Content-Type': 'application/json' } : {}), ...opts.headers },
        body: opts.body === undefined ? undefined : typeof opts.body === 'string' ? opts.body : JSON.stringify(opts.body),
        signal,
    });
    return res;
}

export async function fetchJson<T = any>(url: string, opts: FetchJsonOptions = {}): Promise<T> {
    const res = await fetchWithTimeout(url, opts);
    const text = await res.text();
    let data: any;
    try {
        data = text ? JSON.parse(text) : undefined;
    } catch {
        data = text;
    }
    if (!res.ok) {
        const message = data?.error?.message ?? data?.message ?? (typeof data === 'string' ? data.slice(0, 200) : res.statusText);
        throw new HttpError(res.status, `HTTP ${res.status}: ${message}`, data);
    }
    return data as T;
}

export function isRetryable(error: unknown): boolean {
    if (error instanceof HttpError) return error.status === 429 || error.status >= 500;
    const name = (error as any)?.name;
    if (name === 'AbortError') return false; // caller cancelled
    if (name === 'TimeoutError') return true;
    const code = (error as any)?.cause?.code ?? (error as any)?.code;
    return ['ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT'].includes(code) || error instanceof TypeError;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
