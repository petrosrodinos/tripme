export const PlaceEvents = {
    SUMMARY_PREWARM_REQUESTED: 'summary.prewarm.requested',
} as const;

export interface SummaryPrewarmRequestedEvent {
    placeIds: string[];
    language: string;
}
