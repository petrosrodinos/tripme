import { EmailTemplates } from '@/integrations/notifications/resend/interfaces/mail.interfaces';

export const EmailConfig = {
    // Sender comes from RESEND_FROM (a domain verified in Resend); read lazily so the env is loaded first.
    email_addresses: {
        get verification() {
            return process.env.RESEND_FROM ?? '';
        },
        get confirmation() {
            return process.env.RESEND_FROM ?? '';
        },
    },
    templates: {
        waitlist: {
            subject: 'Waitlist',
            template_id: EmailTemplates.WAITLIST,
        },
    },
};
