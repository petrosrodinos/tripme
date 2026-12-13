import type { AlertKind, ItineraryKind, PartnerCategory, PartnerRequestStatus } from "@/features/agency-workspace/interfaces/workspace.interfaces";

const PARTNER: Record<PartnerCategory, string> = { RESTAURANT: "Restaurant", TASTING: "Tasting", EXCURSION: "Excursion", BOAT: "Boat trip", SHOP: "Shop", OTHER: "Other" };
export const partnerCategoryLabel = (c: string) => PARTNER[c as PartnerCategory] ?? c;

const ITINERARY: Record<ItineraryKind, string> = { STOP: "Visit", MEETING: "Meeting", MEAL: "Meal", HOTEL: "Hotel", TRANSFER: "Transfer", FREE_TIME: "Free time" };
export const itineraryKindLabel = (k: ItineraryKind) => ITINERARY[k] ?? k;
export const ITINERARY_KIND_OPTIONS = (Object.keys(ITINERARY) as ItineraryKind[]).map((k) => ({ value: k, label: ITINERARY[k] }));

const REQUEST: Record<PartnerRequestStatus, string> = { REQUESTED: "Waiting", CONFIRMED: "Confirmed", DECLINED: "Declined", CANCELLED: "Cancelled" };
export const requestStatusLabel = (s: PartnerRequestStatus) => REQUEST[s] ?? s;

const ALERT: Record<AlertKind, string> = { SOS: "SOS", DRIFT: "Away from the group", MISSED_MEETING: "Missed meeting point", WEATHER: "Weather" };
export const alertKindLabel = (k: AlertKind) => ALERT[k] ?? k;
