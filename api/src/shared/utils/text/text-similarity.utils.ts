const STOP_WORDS = new Set([
    'the',
    'of',
    'and',
    'de',
    'la',
    'le',
    'les',
    'du',
    'des',
    'di',
    'del',
    'della',
    'el',
    'los',
    'las',
    'der',
    'die',
    'das',
    'von',
    'st',
    'saint',
    'san',
    'santa',
    'agios',
    'agia',
    'ag',
    'church',
    'museum',
    'temple',
    'ancient',
    'old',
    'holy',
]);

const GREEK_TO_LATIN: Record<string, string> = {
    α: 'a',
    β: 'v',
    γ: 'g',
    δ: 'd',
    ε: 'e',
    ζ: 'z',
    η: 'i',
    θ: 'th',
    ι: 'i',
    κ: 'k',
    λ: 'l',
    μ: 'm',
    ν: 'n',
    ξ: 'x',
    ο: 'o',
    π: 'p',
    ρ: 'r',
    σ: 's',
    ς: 's',
    τ: 't',
    υ: 'y',
    φ: 'f',
    χ: 'ch',
    ψ: 'ps',
    ω: 'o',
};

/** Lowercase, strip diacritics and punctuation, transliterate Greek. */
export function normalizeName(name: string): string {
    const base = name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .split('')
        .map((ch) => GREEK_TO_LATIN[ch] ?? ch)
        .join('');
    return base
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function tokens(name: string): string[] {
    return normalizeName(name)
        .split(' ')
        .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function jaroWinkler(s1: string, s2: string): number {
    if (s1 === s2) return 1;
    if (!s1.length || !s2.length) return 0;
    const matchDistance = Math.max(0, Math.floor(Math.max(s1.length, s2.length) / 2) - 1);
    const s1m = new Array(s1.length).fill(false);
    const s2m = new Array(s2.length).fill(false);
    let matches = 0;
    for (let i = 0; i < s1.length; i++) {
        const start = Math.max(0, i - matchDistance);
        const end = Math.min(i + matchDistance + 1, s2.length);
        for (let j = start; j < end; j++) {
            if (s2m[j] || s1[i] !== s2[j]) continue;
            s1m[i] = s2m[j] = true;
            matches++;
            break;
        }
    }
    if (!matches) return 0;
    let t = 0;
    let k = 0;
    for (let i = 0; i < s1.length; i++) {
        if (!s1m[i]) continue;
        while (!s2m[k]) k++;
        if (s1[i] !== s2[k]) t++;
        k++;
    }
    const jaro = (matches / s1.length + matches / s2.length + (matches - t / 2) / matches) / 3;
    let prefix = 0;
    for (let i = 0; i < Math.min(4, s1.length, s2.length) && s1[i] === s2[i]; i++) prefix++;
    return jaro + prefix * 0.1 * (1 - jaro);
}

/**
 * Name similarity 0..1, combining whole-string Jaro-Winkler with a token-set overlap so that
 * "Acropolis Museum" ≈ "The Acropolis Museum" and "Church of Agia Ekaterini" ≈ "Agia Ekaterini".
 */
export function nameSimilarity(a: string, b: string): number {
    const na = normalizeName(a);
    const nb = normalizeName(b);
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    const jw = jaroWinkler(na, nb);
    const ta = new Set(tokens(a));
    const tb = new Set(tokens(b));
    if (!ta.size || !tb.size) return jw;
    let shared = 0;
    for (const t of ta) {
        if (tb.has(t)) shared++;
        else if ([...tb].some((u) => jaroWinkler(t, u) >= 0.9)) shared += 0.9;
    }
    const tokenScore = shared / Math.min(ta.size, tb.size);
    const sortedJw = jaroWinkler([...ta].sort().join(' '), [...tb].sort().join(' '));
    return Math.max(jw, Math.min(1, tokenScore) * 0.95, sortedJw);
}

export function wordCount(text: string): number {
    return text.trim().split(/\s+/).filter(Boolean).length;
}

export function truncate(text: string, max: number): string {
    return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export function domainOf(url: string): string {
    try {
        return new URL(url).hostname.replace(/^www\./, '');
    } catch {
        return url;
    }
}
