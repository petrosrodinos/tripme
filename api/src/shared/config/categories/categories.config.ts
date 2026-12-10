import { PlaceCategory } from 'generated/prisma';

export interface CategoryConfig {
    id: PlaceCategory;
    label: string;
    /** Google Places (New) types used for Nearby Search `includedTypes`. */
    googleTypes: string[];
    /** Text query used for Text Search along a route. */
    routeQuery: string;
    indoor: boolean;
    visitMinutes: number;
    /** Large sites use a wider match distance for deduplication (§4.1). */
    largeSite: boolean;
    /** Keywords for classifying Wikipedia/Wikidata descriptions. */
    keywords: string[];
    sight: boolean;
}

export const CATEGORIES: Record<Exclude<PlaceCategory, 'OTHER'>, CategoryConfig> = {
    LANDMARK: {
        id: 'LANDMARK',
        label: 'Landmarks & monuments',
        googleTypes: ['historical_landmark', 'monument', 'tourist_attraction'],
        routeQuery: 'tourist attractions and landmarks',
        indoor: false,
        visitMinutes: 20,
        largeSite: false,
        sight: true,
        keywords: ['monument', 'statue', 'memorial', 'landmark', 'tower', 'fountain', 'square', 'bridge', 'lighthouse', 'arch', 'obelisk', 'clock tower', 'palace', 'mansion', 'villa', 'gate'],
    },
    MUSEUM: {
        id: 'MUSEUM',
        label: 'Museums & galleries',
        googleTypes: ['museum', 'art_gallery'],
        routeQuery: 'museums',
        indoor: true,
        visitMinutes: 90,
        largeSite: false,
        sight: true,
        keywords: ['museum', 'gallery', 'art collection', 'exhibition', 'pinakothek', 'μουσείο'],
    },
    RELIGIOUS: {
        id: 'RELIGIOUS',
        label: 'Religious sites',
        googleTypes: ['church', 'mosque', 'synagogue', 'hindu_temple'],
        routeQuery: 'churches monasteries and religious sites',
        indoor: true,
        visitMinutes: 20,
        largeSite: false,
        sight: true,
        keywords: ['church', 'cathedral', 'chapel', 'monastery', 'mosque', 'synagogue', 'temple', 'basilica', 'abbey', 'convent', 'shrine', 'priory', 'minster', 'ναός', 'εκκλησία', 'μονή'],
    },
    NATURE: {
        id: 'NATURE',
        label: 'Parks & nature',
        googleTypes: ['park', 'national_park', 'botanical_garden', 'hiking_area', 'beach'],
        routeQuery: 'parks nature reserves and beaches',
        indoor: false,
        visitMinutes: 45,
        largeSite: true,
        sight: true,
        keywords: ['park', 'garden', 'beach', 'forest', 'lake', 'waterfall', 'cave', 'gorge', 'canyon', 'nature reserve', 'national park', 'mountain', 'island', 'river', 'bay', 'valley', 'spring'],
    },
    VIEWPOINT: {
        id: 'VIEWPOINT',
        label: 'Viewpoints',
        googleTypes: ['observation_deck'],
        routeQuery: 'scenic viewpoints',
        indoor: false,
        visitMinutes: 15,
        largeSite: false,
        sight: true,
        keywords: ['viewpoint', 'lookout', 'observation deck', 'belvedere', 'overlook', 'scenic view', 'hill', 'summit', 'peak'],
    },
    HISTORIC: {
        id: 'HISTORIC',
        label: 'Historic sites & ruins',
        googleTypes: ['historical_place'],
        routeQuery: 'historic sites ruins and castles',
        indoor: false,
        visitMinutes: 60,
        largeSite: true,
        sight: true,
        keywords: [
            'archaeological',
            'ruins',
            'ruin',
            'ancient',
            'castle',
            'fortress',
            'fort',
            'citadel',
            'acropolis',
            'roman',
            'byzantine',
            'medieval',
            'historic site',
            'excavation',
            'tomb',
            'amphitheatre',
            'amphitheater',
            'aqueduct',
            'walls',
            'agora',
            'sanctuary',
            'theatre of',
            'odeon',
            'stoa',
        ],
    },
    CULTURE: {
        id: 'CULTURE',
        label: 'Culture & entertainment',
        googleTypes: ['performing_arts_theater', 'cultural_center', 'amusement_park', 'zoo', 'aquarium'],
        routeQuery: 'theaters cultural centers zoos and aquariums',
        indoor: true,
        visitMinutes: 60,
        largeSite: false,
        sight: true,
        keywords: ['theatre', 'theater', 'opera', 'concert hall', 'cultural centre', 'cultural center', 'zoo', 'aquarium', 'amusement park', 'cinema', 'library'],
    },
    FOOD: {
        id: 'FOOD',
        label: 'Food & drink',
        googleTypes: ['restaurant', 'cafe', 'bakery', 'bar', 'coffee_shop'],
        routeQuery: 'restaurants and cafes',
        indoor: true,
        visitMinutes: 60,
        largeSite: false,
        sight: false,
        keywords: [],
    },
};

export const CATEGORY_IDS = Object.keys(CATEGORIES) as Exclude<PlaceCategory, 'OTHER'>[];
export const SIGHT_CATEGORY_IDS = CATEGORY_IDS.filter((c) => CATEGORIES[c].sight);
export const INDOOR_CATEGORY_IDS = CATEGORY_IDS.filter((c) => CATEGORIES[c].indoor);

/** Words that mark a Wikipedia article as not being a point of interest (streets, stations, institutions...). */
export const NON_POI_KEYWORDS = [
    'station',
    'street',
    'avenue',
    'road',
    'neighbourhood',
    'neighborhood',
    'district',
    'municipality',
    'suburb',
    'school',
    'university',
    'hospital',
    'hotel',
    'company',
    'bank',
    'stadium',
    'football',
    'metro',
    'railway',
    'bus ',
    'airport',
    'embassy',
    'ministry',
    'office building',
    'shopping',
    'mall',
    'prison',
    'cemetery',
    'village',
    'town in',
    'city in',
    'human settlement',
    'constituency',
    'electoral',
    'band',
    'newspaper',
    'television',
    'radio',
    'football club',
    'sports club',
];

const GOOGLE_TYPE_TO_CATEGORY = new Map<string, PlaceCategory>();
for (const id of CATEGORY_IDS) {
    for (const t of CATEGORIES[id].googleTypes) {
        if (!GOOGLE_TYPE_TO_CATEGORY.has(t)) GOOGLE_TYPE_TO_CATEGORY.set(t, id);
    }
}
// Extra Google types that map to categories but are not used as search filters.
const EXTRA_TYPES: Record<string, PlaceCategory> = {
    art_studio: 'MUSEUM',
    history_museum: 'MUSEUM',
    art_museum: 'MUSEUM',
    castle: 'HISTORIC',
    archaeological_site: 'HISTORIC',
    garden: 'NATURE',
    state_park: 'NATURE',
    nature_preserve: 'NATURE',
    scenic_spot: 'VIEWPOINT',
    concert_hall: 'CULTURE',
    opera_house: 'CULTURE',
    amphitheatre: 'CULTURE',
    plaza: 'LANDMARK',
    sculpture: 'LANDMARK',
    fountain: 'LANDMARK',
    place_of_worship: 'RELIGIOUS',
    buddhist_temple: 'RELIGIOUS',
    shinto_shrine: 'RELIGIOUS',
    cathedral: 'RELIGIOUS',
    coffee_shop: 'FOOD',
    cafe: 'FOOD',
    restaurant: 'FOOD',
    bar: 'FOOD',
    bakery: 'FOOD',
    tea_house: 'FOOD',
    ice_cream_shop: 'FOOD',
};
for (const [t, c] of Object.entries(EXTRA_TYPES)) if (!GOOGLE_TYPE_TO_CATEGORY.has(t)) GOOGLE_TYPE_TO_CATEGORY.set(t, c);

/** Picks the internal category for a Google place from its primary type, then its other types. */
export function categoryFromGoogleTypes(primaryType: string | undefined, types: string[] = []): PlaceCategory {
    // Specific types win over the generic "tourist_attraction".
    const ordered = [primaryType, ...types].filter(Boolean) as string[];
    for (const t of ordered) {
        if (t === 'tourist_attraction') continue;
        const c = GOOGLE_TYPE_TO_CATEGORY.get(t);
        if (c) return c;
    }
    if (ordered.includes('tourist_attraction')) return 'LANDMARK';
    if (ordered.some((t) => /restaurant|food|cafe|bar|bakery/.test(t))) return 'FOOD';
    return 'OTHER';
}

/** Classifies a Wikipedia article by its short description and title. Returns null when it is not a sight. */
export function categoryFromText(description: string | undefined, title: string): PlaceCategory | null {
    const text = `${description ?? ''} ${title}`.toLowerCase();
    if (!description && !title) return null;
    const desc = (description ?? '').toLowerCase();
    if (NON_POI_KEYWORDS.some((k) => desc.includes(k))) return null;
    // Order matters: more specific categories first.
    const order: Exclude<PlaceCategory, 'OTHER' | 'FOOD'>[] = ['MUSEUM', 'RELIGIOUS', 'HISTORIC', 'VIEWPOINT', 'CULTURE', 'NATURE', 'LANDMARK'];
    for (const id of order) {
        if (CATEGORIES[id].keywords.some((k) => text.includes(k))) return id;
    }
    return null;
}

export function isIndoor(category: PlaceCategory): boolean {
    return category !== 'OTHER' && CATEGORIES[category].indoor;
}

export function defaultVisitMinutes(category: PlaceCategory): number {
    return category === 'OTHER' ? 30 : CATEGORIES[category].visitMinutes;
}
