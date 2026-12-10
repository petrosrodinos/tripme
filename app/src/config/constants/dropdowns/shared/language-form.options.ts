export const LanguageFormOptions: { id: string; label: string }[] = [
    { id: "en", label: "English" },
    { id: "el", label: "Ελληνικά (Greek)" },
    { id: "es", label: "Español (Spanish)" },
    { id: "fr", label: "Français (French)" },
    { id: "de", label: "Deutsch (German)" },
    { id: "it", label: "Italiano (Italian)" },
];

export const getLanguageLabel = (id: string) => LanguageFormOptions.find((o) => o.id === id)?.label ?? id;
