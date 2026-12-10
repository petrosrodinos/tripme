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

export const WikidataProps = {
    INSTANCE_OF: 'P31',
    INCEPTION: 'P571',
    ARCHITECT: 'P84',
    HERITAGE: 'P1435',
    HEIGHT: 'P2048',
    WEBSITE: 'P856',
    COORDINATES: 'P625',
} as const;
