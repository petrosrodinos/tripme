import { Prisma } from 'generated/prisma';

/** E.164: "+" then 7–15 digits, no leading zero in the country code. */
export const E164_REGEX = /^\+[1-9]\d{6,14}$/;

/** Strips spaces, dashes, dots and brackets; turns a leading "00" into "+". Non-strings pass through. */
export const normalizePhone = (value: unknown): unknown => {
    if (typeof value !== 'string') return value;
    const compact = value.trim().replace(/[\s\-().]/g, '');
    if (!compact) return compact;
    return compact.startsWith('00') ? `+${compact.slice(2)}` : compact;
};

/** "+306912345678" → "+30 ••• •• 5678" (for showing a number to people who didn't type it). */
export const maskPhone = (phone: string): string => (phone.length <= 7 ? phone : `${phone.slice(0, 3)} ••• •• ${phone.slice(-4)}`);

/**
 * Whether a unique-constraint error (P2002) is about the phone column. With the pg driver adapter
 * the constraint comes as `driverAdapterError.cause.constraint` ({ fields } or { index: "users_phone_key" });
 * without an adapter as `meta.target`.
 */
export function isPhoneConflict(e: unknown): boolean {
    if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') return false;
    const meta = e.meta as { target?: unknown; driverAdapterError?: { cause?: { constraint?: { fields?: string[]; index?: string } } } } | undefined;
    const constraint = meta?.driverAdapterError?.cause?.constraint;
    const parts = [...(constraint?.fields ?? []), constraint?.index, ...(Array.isArray(meta?.target) ? meta.target : [meta?.target])];
    return parts.some((p) => typeof p === 'string' && p.includes('phone'));
}
