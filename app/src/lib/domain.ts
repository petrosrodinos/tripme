/** Second-level labels under a country TLD (acme.co.uk, acme.com.gr): the registered domain has 3 labels. Same list as the API. */
const SLD = new Set(["co", "com", "org", "net", "gov", "edu", "ac", "or", "ne", "gr", "ltd", "plc"]);

/** acme.com, acme.co.uk: a bare domain, which can't take a CNAME. Agency custom domains must be subdomains (trips.acme.com). */
export const isBareDomain = (domain: string) => {
    const labels = domain.toLowerCase().replace(/\.$/, "").split(".");
    const n = labels.length >= 3 && labels[labels.length - 1].length === 2 && SLD.has(labels[labels.length - 2]) ? 3 : 2;
    return labels.length <= n;
};
