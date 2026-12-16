import type { ItineraryKind, OrgRole, PartnerRequestStatus, TripAlertKind } from 'generated/prisma';
import type { TripStatus, TripSummary } from './agencies.interface';

// ───────────── CRM ─────────────

export interface CustomerTrip {
    trip_id: string;
    name: string;
    starts_on: string;
    ends_on: string;
    status: TripStatus;
    group_id: string;
    group_name: string;
    /** joined: a traveller in the trip group; invited: invite still open. */
    state: 'joined' | 'invited';
}

export interface CustomerRow {
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    tags: string[];
    has_account: boolean;
    /** Trips the customer travelled on (joined). */
    trip_count: number;
    /** Trips with an open invite. */
    invited_count: number;
    last_trip: { id: string; name: string; starts_on: string; status: TripStatus } | null;
    updated_at: Date;
}

export interface CustomerDetail extends CustomerRow {
    notes: string | null;
    /** Emergency and health details: the same record as the traveller's own emergency card. */
    profile: TravellerProfileView;
    /**
     * The customer has an account, so the details are theirs: hidden (and `profile` empty) until one of the
     * agency's trips with them is running. The agency can still add or replace details.
     */
    profile_locked: boolean;
    trips: CustomerTrip[];
    created_at: Date;
}

// ───────────── Overview ─────────────

export interface MeetingToday {
    trip_id: string;
    trip_name: string;
    group_id: string;
    group_name: string;
    meeting_point: string;
    meet_at: Date | null;
    here: number;
    total: number;
}

export interface AgencyOverview {
    counts: {
        trips_ongoing: number;
        trips_upcoming: number;
        /** Distinct travellers on trips starting this calendar year. */
        travellers_season: number;
        customers: number;
        repeat_customers: number;
        open_alerts: number;
        open_requests: number;
        pending_invites: number;
    };
    /** Running now and starting in the next 7 days. */
    trips: TripSummary[];
    meetings: MeetingToday[];
    alerts: TripAlertView[];
    requests: PartnerRequestView[];
}

// ───────────── Branding ─────────────

export interface AgencyBranding {
    organization_id: string;
    name: string;
    app_name: string | null;
    brand_color: string | null;
    logo_url: string | null;
    custom_domain: string | null;
    website: string | null;
    support_phone: string | null;
    review_url: string | null;
}

// ───────────── Knowledge ─────────────

export interface KnowledgeView {
    id: string;
    title: string;
    body: string;
    trip_id: string | null;
    created_at: Date;
    updated_at: Date;
}

// ───────────── Itinerary ─────────────

export interface ItineraryItemView {
    id: string;
    day: string;
    start_time: string | null;
    end_time: string | null;
    kind: ItineraryKind;
    title: string;
    notes: string | null;
    group_id: string | null;
    place_name: string | null;
    lat: number | null;
    lng: number | null;
    address: string | null;
    local_address: string | null;
    place_id: string | null;
    outdoor: boolean;
    updated_at: Date;
}

// ───────────── Announcements ─────────────

export interface AnnouncementView {
    id: string;
    body: string;
    group_id: string | null;
    group_name: string | null;
    author: string | null;
    sms_fallback: boolean;
    recipients: number;
    push_sent: number;
    sms_sent: number;
    created_at: Date;
}

// ───────────── Alerts ─────────────

export interface TripAlertView {
    id: string;
    kind: TripAlertKind;
    message: string;
    trip: { id: string; name: string };
    group: { id: string; name: string } | null;
    traveller: { id: string; name: string; phone: string | null } | null;
    lat: number | null;
    lng: number | null;
    /** Weather suggestions: the stops to swap. */
    data: Record<string, unknown>;
    created_at: Date;
    resolved_at: Date | null;
    resolved_by: string | null;
}

// ───────────── Emergency cards ─────────────

/** A person's emergency and health details: one record, edited by the traveller and by their agency. */
export interface TravellerProfileView {
    full_name: string | null;
    /** YYYY-MM-DD */
    date_of_birth: string | null;
    nationality: string | null;
    preferred_language: string | null;
    blood_type: string | null;
    allergies: string | null;
    medications: string | null;
    dietary: string | null;
    medical_notes: string | null;
    insurance_provider: string | null;
    insurance_policy: string | null;
    insurance_phone: string | null;
    emergency_contact_name: string | null;
    emergency_contact_relation: string | null;
    emergency_contact_phone: string | null;
    updated_at: Date | null;
}

export interface TravellerCardView {
    user_id: string;
    name: string;
    phone: string | null;
    group_name: string;
    card: TravellerProfileView | null;
}

// ───────────── Partners ─────────────

export interface PartnerView {
    id: string;
    name: string;
    category: string;
    description: string | null;
    price_text: string | null;
    booking_url: string | null;
    lat: number;
    lng: number;
    address: string | null;
    trip_id: string | null;
    active: boolean;
    request_count: number;
}

export interface PartnerRequestView {
    id: string;
    status: PartnerRequestStatus;
    note: string | null;
    partner: { id: string; name: string };
    trip: { id: string; name: string };
    traveller: { id: string; name: string; email: string; phone: string | null };
    created_at: Date;
}

// ───────────── Traveller side ─────────────

export interface MyTripSummary {
    id: string;
    name: string;
    description: string | null;
    starts_on: string;
    ends_on: string;
    status: TripStatus;
    groups: { id: string; name: string }[];
    branding: AgencyBranding;
    /** The user is the agency's staff (guide or owner) rather than a traveller. */
    staff_role: OrgRole | null;
}

export interface MyTripView extends MyTripSummary {
    itinerary: ItineraryItemView[];
    announcements: AnnouncementView[];
    partners: (PartnerView & { my_request: { status: PartnerRequestStatus; note: string | null } | null })[];
    guides: { id: string; name: string; phone: string | null; group_name: string; job_title: string | null; languages: string | null }[];
    hotel: ItineraryItemView | null;
    open_sos: { id: string; created_at: Date } | null;
    has_emergency_card: boolean;
    /** The AI guide can answer questions about the trip. */
    can_ask: boolean;
    recap_available: boolean;
}

export interface TripQuestionView {
    id: string;
    question: string;
    answer: string;
    failed: boolean;
    created_at: Date;
}

export interface TripRecapView {
    trip: { id: string; name: string; starts_on: string; ends_on: string };
    branding: AgencyBranding;
    places: { id: string; name: string; category: string; city: string | null; visited_at: Date | null; note: string | null; photo_url: string | null }[];
    static_map: string | null;
    stats: { places: number; photos: number; days: number };
    review_url: string | null;
    next_trip: { title: string; text: string | null; url: string | null } | null;
}

export interface TripSettingsView {
    drift_alert_m: number | null;
    review_url: string | null;
    next_trip_title: string | null;
    next_trip_text: string | null;
    next_trip_url: string | null;
}
