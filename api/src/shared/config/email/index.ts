import { EmailTemplates } from '@/integrations/notifications/resend/interfaces/mail.interfaces';

export const EmailConfig = {
    // Sender must be on a domain verified in Resend.
    email_addresses: {
        verification: 'TripMe <info@logiqdev.com>',
        confirmation: 'TripMe <info@logiqdev.com>',
    },
    templates: {
        waitlist: {
            subject: 'Waitlist',
            template_id: EmailTemplates.WAITLIST,
        },
    },
};
