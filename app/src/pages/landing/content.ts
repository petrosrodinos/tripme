import type { PlaceCategory } from "@/features/places/interfaces/places.interfaces";

/** Demo places for the landing hero map (Plaka, Athens). x/y are in the 600×480 map viewBox. */
export interface DemoPlace {
    id: string;
    name: string;
    category: PlaceCategory;
    x: number;
    y: number;
    distance: string;
    walk: string;
    summary: string;
    sources: string[];
}

export const MAP_SIZE = { w: 600, h: 480 };
export const USER_POS = { x: 390, y: 282 };

export const DEMO_PLACES: DemoPlace[] = [
    {
        id: "museum",
        name: "Acropolis Museum",
        category: "MUSEUM",
        x: 332,
        y: 336,
        distance: "310 m",
        walk: "4 min walk",
        summary:
            "A glass-and-concrete museum by Bernard Tschumi, opened in 2009 at the foot of the Acropolis. Glass floors at the entrance look down on an excavated ancient neighbourhood. The top-floor gallery is turned to line up with the Parthenon, so you see the frieze with the temple itself through the windows. Go up there first, before the afternoon crowds.",
        sources: ["Wikipedia", "Google Maps"],
    },
    {
        id: "parthenon",
        name: "Parthenon",
        category: "LANDMARK",
        x: 252,
        y: 196,
        distance: "630 m",
        walk: "8 min walk",
        summary:
            "The temple of Athena on the Acropolis, finished in 438 BC under Pericles. It served as a treasury, a church and a mosque before an explosion in 1687 blew out its centre. Restoration has been going on since the 1970s, so expect scaffolding. Arrive at opening time: the marble is cooler and the queue is shorter.",
        sources: ["Wikipedia", "Wikidata"],
    },
    {
        id: "odeon",
        name: "Odeon of Herodes Atticus",
        category: "CULTURE",
        x: 196,
        y: 262,
        distance: "760 m",
        walk: "10 min walk",
        summary:
            "A Roman stone theatre built in 161 AD by Herodes Atticus in memory of his wife, Regilla. It was restored in the 1950s and still hosts concerts and plays on summer evenings. Outside show nights you can see the whole bowl from the path up to the Acropolis.",
        sources: ["Wikipedia", "Google Maps"],
    },
    {
        id: "anafiotika",
        name: "Anafiotika",
        category: "HISTORIC",
        x: 318,
        y: 152,
        distance: "560 m",
        walk: "7 min walk",
        summary:
            "A few lanes of whitewashed houses on the Acropolis slope, built in the 19th century by builders from the island of Anafi who came to work on King Otto's palace. They copied the homes they knew, so it looks like a Cycladic village in the middle of Athens. The paths are narrow and residential; keep your voice down.",
        sources: ["Wikipedia"],
    },
    {
        id: "rangavas",
        name: "Agios Nikolaos Rangavas",
        category: "RELIGIOUS",
        x: 412,
        y: 118,
        distance: "640 m",
        walk: "8 min walk",
        summary:
            "A small 11th-century Byzantine church in Plaka, built into the walls of an older house of the Rangavas family. Its bell is said to be the first to ring in Athens after the city was freed from Ottoman rule in 1833. Look for the ancient column pieces reused in its walls.",
        sources: ["Wikipedia", "Google Maps"],
    },
    {
        id: "filopappou",
        name: "Filopappou Hill",
        category: "VIEWPOINT",
        x: 140,
        y: 372,
        distance: "1.0 km",
        walk: "13 min walk",
        summary:
            "A pine-covered hill south-west of the Acropolis, topped by the marble tomb of Philopappos, a Roman-era prince who died around 116 AD. The summit faces the Parthenon straight on, with the sea behind you. It is the classic spot for sunset; bring water, the path is stony.",
        sources: ["Wikipedia", "Wikidata"],
    },
    {
        id: "garden",
        name: "National Garden",
        category: "NATURE",
        x: 528,
        y: 150,
        distance: "740 m",
        walk: "9 min walk",
        summary:
            "Fifteen hectares of shade next to Parliament, laid out for Queen Amalia from 1838 as the royal palace garden. It has ponds, a small zoo and Roman mosaics found during planting. On a hot afternoon it is several degrees cooler than the streets around it.",
        sources: ["Wikipedia", "Google Maps"],
    },
];

export const ROUTE_STOPS: { km: number; name: string; category: PlaceCategory; offRoute: string; detour: string }[] = [
    { km: 74, name: "Archaeological Museum of Thebes", category: "MUSEUM", offRoute: "In town", detour: "~10 min detour" },
    { km: 118, name: "Krya springs, Livadeia", category: "NATURE", offRoute: "1.2 km off route", detour: "~6 min detour" },
    { km: 146, name: "Hosios Loukas Monastery", category: "RELIGIOUS", offRoute: "11 km off route", detour: "~25 min detour" },
    { km: 170, name: "Arachova", category: "VIEWPOINT", offRoute: "On route", detour: "No detour" },
];

export const DAY_PLAN: { time: string; name: string; category: PlaceCategory; note: string; tone?: "info" | "warning" }[] = [
    { time: "13:00", name: "Agios Nikolaos Rangavas", category: "RELIGIOUS", note: "20 min" },
    { time: "13:35", name: "Anafiotika", category: "HISTORIC", note: "30 min, walking the lanes" },
    { time: "14:20", name: "Acropolis Museum", category: "MUSEUM", note: "Moved here: rain from 14:00", tone: "info" },
    { time: "16:30", name: "National Garden", category: "NATURE", note: "Zoo closes at 17:00", tone: "warning" },
    { time: "18:40", name: "Filopappou Hill", category: "VIEWPOINT", note: "Sunset at 19:12" },
];
