import type { Request, Response } from 'express';

export interface SseChannel {
    send(event: string, data: unknown): void;
    close(): void;
    readonly closed: boolean;
    /** Aborted when the client disconnects (e.g. presses Stop). */
    readonly signal: AbortSignal;
}

/** Opens a Server-Sent Events channel on an Express response. */
export function openSse(req: Request, res: Response): SseChannel {
    const controller = new AbortController();
    let closed = false;
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': open\n\n');
    const heartbeat = setInterval(() => !closed && res.write(': ping\n\n'), 15000);
    const onClose = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        controller.abort();
    };
    // `close` on the response fires when the client disconnects or we end it.
    res.on('close', onClose);
    req.on('aborted', onClose);
    return {
        send(event, data) {
            if (closed) return;
            res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
        },
        close() {
            if (closed) return;
            clearInterval(heartbeat);
            closed = true;
            res.end();
        },
        get closed() {
            return closed;
        },
        signal: controller.signal,
    };
}
