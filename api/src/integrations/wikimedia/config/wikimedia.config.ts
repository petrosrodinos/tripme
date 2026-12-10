// Wikimedia (Wikipedia / Wikidata) needs no API key, but its User-Agent policy requires every
// client to send a descriptive User-Agent with contact info: https://meta.wikimedia.org/wiki/User-Agent_policy
// Contact (URL or email) comes from env so no personal details are hard-coded.
const contact = process.env.WIKIMEDIA_CONTACT?.trim();
export const WIKIMEDIA_USER_AGENT = `TripMe/1.0${contact ? ` (${contact})` : ''}`;

export const WIKIMEDIA_HEADERS = { 'User-Agent': WIKIMEDIA_USER_AGENT, 'Api-User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'application/json' };

export const wikipediaApi = (lang: string) => `https://${lang}.wikipedia.org/w/api.php`;
export const wikipediaRest = (lang: string) => `https://${lang}.wikipedia.org/api/rest_v1`;
export const WIKIDATA_API = 'https://www.wikidata.org/w/api.php';

/** Supported Wikipedia language codes (matches the summary languages in §3.15 plus English fallback). */
export const SUPPORTED_WIKI_LANGS = ['en', 'el', 'es', 'fr', 'de', 'it'];

/**
 * Main local-language Wikipedia per country (ISO 3166-1 alpha-2). The local article is often far richer
 * than the English one for local landmarks, so it is read as extra grounding.
 */
export const COUNTRY_WIKI_LANG: Record<string, string> = {
    GR: 'el',
    CY: 'el',
    ES: 'es',
    MX: 'es',
    AR: 'es',
    CO: 'es',
    CL: 'es',
    PE: 'es',
    FR: 'fr',
    BE: 'fr',
    LU: 'fr',
    MC: 'fr',
    DE: 'de',
    AT: 'de',
    CH: 'de',
    LI: 'de',
    IT: 'it',
    SM: 'it',
    VA: 'it',
    PT: 'pt',
    BR: 'pt',
    NL: 'nl',
    TR: 'tr',
    HR: 'hr',
    PL: 'pl',
    CZ: 'cs',
    SK: 'sk',
    HU: 'hu',
    RO: 'ro',
    BG: 'bg',
    RS: 'sr',
    SI: 'sl',
    SE: 'sv',
    NO: 'no',
    DK: 'da',
    FI: 'fi',
    RU: 'ru',
    UA: 'uk',
    JP: 'ja',
    CN: 'zh',
    KR: 'ko',
    EG: 'ar',
    MA: 'ar',
    IL: 'he',
    AL: 'sq',
    MT: 'mt',
    IS: 'is',
};

export const WikidataProps = {
    INSTANCE_OF: 'P31',
    INCEPTION: 'P571',
    ARCHITECT: 'P84',
    HERITAGE: 'P1435',
    HEIGHT: 'P2048',
    WEBSITE: 'P856',
    COORDINATES: 'P625',
} as const;
