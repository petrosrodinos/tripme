import { EmailTemplates } from '@/integrations/notifications/resend/interfaces/mail.interfaces';

export const EmailConfig = {
    // Sender comes from RESEND_FROM (a domain verified in Resend); read lazily so the env is loaded first.
    email_addresses: {
        get verification() {
            return process.env.RESEND_FROM ?? '';
        },
        get alert() {
            return process.env.RESEND_FROM ?? '';
        },
    },
    templates: {
        waitlist: {
            subject: 'Project - Waitlist',
            template_id: EmailTemplates.WAITLIST,
        },
        password_reset: {
            subject: 'Reset your password',
            template_id: EmailTemplates.PASSWORD_RESET,
        },
        email_changed: {
            subject: 'Your TripMe email was changed',
            template_id: EmailTemplates.EMAIL_CHANGED,
        },
        trip_invite: {
            template_id: EmailTemplates.TRIP_INVITE,
        },
        agency_invite: {
            template_id: EmailTemplates.AGENCY_INVITE,
        },
    },
};
