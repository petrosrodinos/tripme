jest.mock('web-push', () => ({ __esModule: true, default: { setVapidDetails: jest.fn() }, WebPushError: class extends Error {} }));
import { FcmAdapter } from '@/integrations/push/fcm.adapter';
import { FCM_PREFIX, NotificationsService } from './notifications.service';

const make = () => {
    const prisma = { pushSubscription: { upsert: jest.fn().mockResolvedValue({}), deleteMany: jest.fn().mockResolvedValue({}), delete: jest.fn().mockResolvedValue({}) } };
    const web = { enabled: true, publicKey: 'k', send: jest.fn().mockResolvedValue('sent') };
    const fcm = { enabled: true, send: jest.fn().mockResolvedValue('sent') };
    return { svc: new NotificationsService(prisma as never, web as never, fcm as never), prisma, web, fcm };
};

describe('NotificationsService native devices (§12.3)', () => {
    it('stores an FCM token as a subscription row (moving it to whoever signs in), with the rain-alert area only as a grid cell', async () => {
        const { svc, prisma } = make();
        const res = await svc.saveDevice('u1', { token: 'tok_abcdefghijklmnopqrstuvwxyz', platform: 'android', lat: 35.33871, lng: 25.14422 });
        expect(res).toEqual({ registered: true, delivering: true });
        const arg = prisma.pushSubscription.upsert.mock.calls[0][0];
        expect(arg.where).toEqual({ endpoint: `${FCM_PREFIX}tok_abcdefghijklmnopqrstuvwxyz` });
        expect(arg.create).toMatchObject({ user_uuid: 'u1', platform: 'android', p256dh: '', auth: '' });
        expect(arg.update).toMatchObject({ user_uuid: 'u1' });
        expect(arg.create.area_lat).not.toBe(35.33871);
    });

    it('routes native rows to FCM and web rows to Web Push; drops tokens FCM reports gone', async () => {
        const { svc, web, fcm, prisma } = make();
        await svc.sendTo({ id: 'w', endpoint: 'https://push.example/abc', p256dh: 'p', auth: 'a' }, { title: 't', body: 'b' });
        expect(web.send).toHaveBeenCalledTimes(1);
        expect(fcm.send).not.toHaveBeenCalled();
        fcm.send.mockResolvedValueOnce('gone');
        expect(await svc.sendTo({ id: 'n', endpoint: `${FCM_PREFIX}tok123`, p256dh: '', auth: '' }, { title: 't', body: 'b', url: '/trip/1' })).toBe('gone');
        expect(fcm.send).toHaveBeenCalledWith('tok123', { title: 't', body: 'b', url: '/trip/1' });
        expect(prisma.pushSubscription.delete).toHaveBeenCalledWith({ where: { id: 'n' } });
    });
});

describe('FcmAdapter', () => {
    const sa = { project_id: 'p', client_email: 'x@p.iam.gserviceaccount.com', private_key: '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n' };
    it('reads the service account raw or base64, and stays off without one', () => {
        expect(FcmAdapter.parse(JSON.stringify(sa))?.project_id).toBe('p');
        expect(FcmAdapter.parse(Buffer.from(JSON.stringify(sa)).toString('base64'))?.client_email).toBe(sa.client_email);
        expect(FcmAdapter.parse('')).toBeNull();
        expect(FcmAdapter.parse('{"project_id":"p"}')).toBeNull();
        expect(new FcmAdapter({ get: () => undefined } as never).enabled).toBe(false);
    });
});
