import type { OrgRole, Paginated, TripStatus, TripSummary } from "@/features/agencies/interfaces/agencies.interfaces";

export const ItineraryKinds = { STOP: "STOP", MEETING: "MEETING", MEAL: "MEAL", HOTEL: "HOTEL", TRANSFER: "TRANSFER", FREE_TIME: "FREE_TIME" } as const;
export type ItineraryKind = (typeof ItineraryKinds)[keyof typeof ItineraryKinds];

export const AlertKinds = { SOS: "SOS", DRIFT: "DRIFT", MISSED_MEETING: "MISSED_MEETING", WEATHER: "WEATHER" } as const;
export type AlertKind = (typeof AlertKinds)[keyof typeof AlertKinds];

export const PartnerRequestStatuses = { REQUESTED: "REQUESTED", CONFIRMED: "CONFIRMED", DECLINED: "DECLINED", CANCELLED: "CANCELLED" } as const;
export type PartnerRequestStatus = (typeof PartnerRequestStatuses)[keyof typeof PartnerRequestStatuses];

export const PartnerCategories = ["RESTAURANT", "TASTING", "EXCURSION", "BOAT", "SHOP", "OTHER"] as const;
export type PartnerCategory = (typeof PartnerCategories)[number];

// ───────────── CRM ─────────────

export interface CustomerTrip {
    trip_id: string;
    name: string;
    starts_on: string;
    ends_on: string;
    status: TripStatus;
    group_id: string;
    group_name: string;
    state: "joined" | "invited";
}

export interface CustomerRow {
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    tags: string[];
    has_account: boolean;
    trip_count: number;
    invited_count: number;
    last_trip: { id: string; name: string; starts_on: string; status: TripStatus } | null;
    updated_at: string;
}

export interface CustomerDetail extends CustomerRow {
    notes: string | null;
    /** Emergency and health details: the same record as the traveller's own emergency card. */
    profile: TravellerProfile;
    /** The customer has an account, so the details are theirs: hidden until one of the agency's trips with them is running (adding or replacing is still possible). */
    profile_locked: boolean;
    trips: CustomerTrip[];
    created_at: string;
}

export interface CustomerPage extends Paginated<CustomerRow> {
    tags: string[];
}

export interface CustomerFilter {
    q?: string;
    tag?: string;
    trip_id?: string;
    repeat?: boolean;
    page?: number;
}

export interface CustomerInput {
    name?: string | null;
    email?: string | null;
    phone?: string | null;
    notes?: string | null;
    tags?: string[];
    /** Only the fields to set (left out = unchanged, null = cleared). */
    profile?: TravellerProfileInput;
}

// ───────────── Overview ─────────────

export interface MeetingToday {
    trip_id: string;
    trip_name: string;
    group_id: string;
    group_name: string;
    meeting_point: string;
    meet_at: string | null;
    here: number;
    total: number;
}

export interface AgencyOverview {
    counts: {
        trips_ongoing: number;
        trips_upcoming: number;
        travellers_season: number;
        customers: number;
        repeat_customers: number;
        open_alerts: number;
        open_requests: number;
        pending_invites: number;
    };
    trips: TripSummary[];
    meetings: MeetingToday[];
    alerts: TripAlert[];
    requests: PartnerRequest[];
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

/** pending: DNS not right yet · connecting: DNS verified, HTTPS on its way · active: live. */
export type DomainStatus = "none" | "pending" | "connecting" | "active";

export interface DnsRecord {
    type: "CNAME" | "TXT";
    /** As most DNS providers ask for it ("trips", "_tripme.trips"). */
    name: string;
    host: string;
    value: string;
    purpose: "routing" | "ownership" | "host";
}

export interface CustomDomainSetup {
    domain: string | null;
    status: DomainStatus;
    records: DnsRecord[];
    ownership: boolean;
    routing: boolean;
    https: boolean;
    problems: string[];
    checked_at: string | null;
    verified_at: string | null;
    next_check_at: string | null;
}

export type BrandingInput = Partial<Omit<AgencyBranding, "organization_id" | "name" | "logo_url">>;

// ───────────── Knowledge ─────────────

export interface KnowledgeEntry {
    id: string;
    title: string;
    body: string;
    trip_id: string | null;
    created_at: string;
    updated_at: string;
}

export interface KnowledgeInput {
    title: string;
    body: string;
    trip_id?: string | null;
}

// ───────────── Itinerary ─────────────

export interface ItineraryItem {
    id: string;
    /** YYYY-MM-DD */
    day: string;
    /** HH:mm, local to the trip */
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
    updated_at: string;
}

export interface ItineraryInput {
    day: string;
    start_time?: string | null;
    end_time?: string | null;
    kind: ItineraryKind;
    title: string;
    notes?: string | null;
    group_id?: string | null;
    place_name?: string | null;
    lat?: number | null;
    lng?: number | null;
    address?: string | null;
    local_address?: string | null;
    outdoor?: boolean;
    /** Tell the travellers (default yes). */
    notify?: boolean;
}

// ───────────── Announcements ─────────────

export interface Announcement {
    id: string;
    body: string;
    group_id: string | null;
    group_name: string | null;
    author: string | null;
    sms_fallback: boolean;
    recipients: number;
    push_sent: number;
    sms_sent: number;
    created_at: string;
}

export interface AnnouncementInput {
    body: string;
    group_id?: string | null;
    sms_fallback?: boolean;
}

// ───────────── Alerts ─────────────

/** A guest who wasn't at the meeting point when the alert fired, with what staff need to find them. */
export interface MissingGuest {
    id: string;
    name: string | null;
    email?: string | null;
    phone?: string | null;
    in_group?: boolean;
    /** Set once they have turned up since the alert. */
    arrived_at?: string | null;
    /** They share their live location with the group. */
    sharing?: boolean;
    last_seen?: { lat: number; lng: number; at: string } | null;
    distance_m?: number | null;
}

export interface TripAlert {
    id: string;
    kind: AlertKind;
    message: string;
    trip: { id: string; name: string };
    group: { id: string; name: string } | null;
    traveller: { id: string; name: string; phone: string | null } | null;
    lat: number | null;
    lng: number | null;
    data: {
        swap_with_id?: string | null;
        swap_title?: string | null;
        swap_when?: string | null;
        item_title?: string;
        item_when?: string;
        probability?: number;
        applied?: boolean;
        distance_m?: number;
        missing?: MissingGuest[];
        meeting?: { name: string; lat: number; lng: number; address: string | null } | null;
        meeting_point?: string;
        meet_at?: string;
        phone?: string | null;
        [key: string]: unknown;
    };
    created_at: string;
    resolved_at: string | null;
    resolved_by: string | null;
}

export type AlertStatus = "open" | "resolved" | "all";

// ───────────── Emergency cards ─────────────

/** A person's emergency and health details: one record, edited by the traveller in the app and by their agency on the customer. */
export interface TravellerProfile {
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
    updated_at: string | null;
}

export type TravellerProfileInput = Partial<Omit<TravellerProfile, "updated_at">>;

export interface TravellerCard {
    user_id: string;
    name: string;
    phone: string | null;
    group_name: string;
    card: TravellerProfile | null;
}

// ───────────── Partners ─────────────

export interface Partner {
    id: string;
    name: string;
    category: PartnerCategory;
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

export interface PartnerInput {
    name: string;
    category: PartnerCategory;
    description?: string | null;
    price_text?: string | null;
    booking_url?: string | null;
    lat: number;
    lng: number;
    address?: string | null;
    trip_id?: string | null;
    active?: boolean;
}

export interface PartnerRequest {
    id: string;
    status: PartnerRequestStatus;
    note: string | null;
    partner: { id: string; name: string };
    trip: { id: string; name: string };
    traveller: { id: string; name: string; email: string; phone: string | null };
    created_at: string;
}

// ───────────── Trip settings ─────────────

export interface TripSettings {
    drift_alert_m: number | null;
    review_url: string | null;
    next_trip_title: string | null;
    next_trip_text: string | null;
    next_trip_url: string | null;
}

export type { OrgRole };
