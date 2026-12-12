import { Prisma } from 'generated/prisma';
import { isPhoneConflict, maskPhone, normalizePhone } from './phone.utils';

const p2002 = (meta: Record<string, unknown>) => new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'test', meta });

describe('phone utils', () => {
    it('detects a phone conflict reported by the pg adapter (index name)', () => {
        expect(isPhoneConflict(p2002({ driverAdapterError: { cause: { constraint: { index: 'users_phone_key' } } } }))).toBe(true);
    });
    it('detects a phone conflict reported as fields or target', () => {
        expect(isPhoneConflict(p2002({ driverAdapterError: { cause: { constraint: { fields: ['phone'] } } } }))).toBe(true);
        expect(isPhoneConflict(p2002({ target: ['phone'] }))).toBe(true);
    });
    it('is false for an email conflict or other errors', () => {
        expect(isPhoneConflict(p2002({ driverAdapterError: { cause: { constraint: { index: 'users_email_key' } } } }))).toBe(false);
        expect(isPhoneConflict(new Error('x'))).toBe(false);
    });
    it('normalizes and masks numbers', () => {
        expect(normalizePhone(' 0030 691-234 5678 ')).toBe('+306912345678');
        expect(maskPhone('+306912345678')).toBe('+30 ••• •• 5678');
    });
});
