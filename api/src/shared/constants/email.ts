import { EmailTemplates } from '@/integrations/notifications/resend/interfaces/mail.interfaces';

export const EmailConfig = {
    // Sender must be on a domain verified in Resend.
    email_addresses: {
        verification: 'TripMe <info@logiqdev.com>',
        alert: 'TripMe <info@logiqdev.com>',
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
