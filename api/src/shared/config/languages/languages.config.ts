/** Languages offered for AI summaries and answers (§3.15). Config-driven: add a code here to offer it. */
export const SUPPORTED_LANGUAGES = [
    { code: 'en', name: 'English' },
    { code: 'el', name: 'Greek' },
    { code: 'es', name: 'Spanish' },
    { code: 'fr', name: 'French' },
    { code: 'de', name: 'German' },
    { code: 'it', name: 'Italian' },
] as const;

export const LANGUAGE_CODES = SUPPORTED_LANGUAGES.map((l) => l.code) as string[];

export const languageName = (code: string) => SUPPORTED_LANGUAGES.find((l) => l.code === code)?.name ?? 'English';

export const normalizeLanguage = (code?: string | null) => (code && LANGUAGE_CODES.includes(code) ? code : 'en');
