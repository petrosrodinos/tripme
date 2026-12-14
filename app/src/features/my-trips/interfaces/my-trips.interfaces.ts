import type { OrgRole, TripStatus } from "@/features/agencies/interfaces/agencies.interfaces";
import type { AgencyBranding, Announcement, ItineraryItem, Partner, PartnerRequestStatus } from "@/features/agency-workspace/interfaces/workspace.interfaces";

export interface MyTripSummary {
    id: string;
    name: string;
    description: string | null;
    starts_on: string;
    ends_on: string;
    status: TripStatus;
    groups: { id: string; name: string }[];
    branding: AgencyBranding;
    staff_role: OrgRole | null;
}

export interface MyTripPartner extends Partner {
    my_request: { status: PartnerRequestStatus; note: string | null } | null;
}

export interface MyTrip extends MyTripSummary {
    itinerary: ItineraryItem[];
    announcements: Announcement[];
    partners: MyTripPartner[];
    guides: { id: string; name: string; phone: string | null; group_name: string; job_title: string | null; languages: string | null }[];
    hotel: ItineraryItem | null;
    open_sos: { id: string; created_at: string } | null;
    has_emergency_card: boolean;
    can_ask: boolean;
    recap_available: boolean;
}

export interface TripQuestion {
    id: string;
    question: string;
    answer: string;
    failed: boolean;
    created_at: string;
}

export interface TripRecap {
    trip: { id: string; name: string; starts_on: string; ends_on: string };
    branding: AgencyBranding;
    places: { id: string; name: string; category: string; city: string | null; visited_at: string | null; note: string | null; photo_url: string | null }[];
    static_map: string | null;
    stats: { places: number; photos: number; days: number };
    review_url: string | null;
    next_trip: { title: string; text: string | null; url: string | null } | null;
}

export interface SosInput {
    lat?: number;
    lng?: number;
    accuracy?: number;
    message?: string | null;
}
