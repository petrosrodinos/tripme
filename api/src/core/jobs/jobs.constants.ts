export const JobTypes = {
    SUMMARY_PREWARM: 'SUMMARY_PREWARM',
    SUMMARY_REGENERATE: 'SUMMARY_REGENERATE',
    OFFLINE_PACK_BUILD: 'OFFLINE_PACK_BUILD',
    OFFLINE_PACK_FINALIZE: 'OFFLINE_PACK_FINALIZE',
    JOURNAL_FILE_DELETE: 'JOURNAL_FILE_DELETE',
} as const;
export type JobType = (typeof JobTypes)[keyof typeof JobTypes];

export const JobEvents = {
    KICK: 'jobs.kick',
} as const;

export const JobPriorities = {
    LOW: -10,
    NORMAL: 0,
    HIGH: 10,
} as const;
