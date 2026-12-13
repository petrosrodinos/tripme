export const GcsFolders = {
    documents: 'documents',
    avatars: 'avatars',
    uploads: 'uploads',
    journal: 'journal',
    branding: 'branding',
} as const;

export type GcsFolderKey = keyof typeof GcsFolders;
export type GcsFolderPath = (typeof GcsFolders)[GcsFolderKey];

export const DEFAULT_GCS_FOLDER = GcsFolders.documents;
