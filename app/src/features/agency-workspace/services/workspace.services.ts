import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { Paginated, TripDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import type {
    AgencyBranding,
    CustomDomainSetup,
    AgencyOverview,
    AlertStatus,
    Announcement,
    AnnouncementInput,
    BrandingInput,
    CustomerDetail,
    CustomerFilter,
    CustomerInput,
    CustomerPage,
    ItineraryInput,
    ItineraryItem,
    KnowledgeEntry,
    KnowledgeInput,
    Partner,
    PartnerInput,
    PartnerRequest,
    PartnerRequestStatus,
    TravellerCard,
    TripAlert,
    TripSettings,
} from "../interfaces/workspace.interfaces";

const call = async <T>(request: () => Promise<{ data: T }>, fallback: string): Promise<T> => {
    try {
        return (await request()).data;
    } catch (error) {
        throw toApiError(error, fallback);
    }
};

const R = ApiRoutes.agencies;
const T = ApiRoutes.trips;

export const getOverview = (agencyId: string) => call<AgencyOverview>(() => axiosInstance.get(R.overview(agencyId)), "Couldn't load the overview.");

// CRM
export const getCustomers = (agencyId: string, f: CustomerFilter) =>
    call<CustomerPage>(
        () =>
            axiosInstance.get(R.customers(agencyId), {
                params: { q: f.q || undefined, tag: f.tag || undefined, trip_id: f.trip_id || undefined, repeat: f.repeat || undefined, page: f.page ?? 1, limit: 50 },
            }),
        "Couldn't load the customers."
    );
export const getCustomer = (agencyId: string, id: string) => call<CustomerDetail>(() => axiosInstance.get(R.customer(agencyId, id)), "Couldn't load the customer.");
export const createCustomer = (agencyId: string, input: CustomerInput) => call<CustomerDetail>(() => axiosInstance.post(R.customers(agencyId), input), "Couldn't add the customer.");
export const updateCustomer = (agencyId: string, id: string, input: CustomerInput) => call<CustomerDetail>(() => axiosInstance.patch(R.customer(agencyId, id), input), "Couldn't save the customer.");
export const deleteCustomer = (agencyId: string, id: string) => call<{ deleted: boolean }>(() => axiosInstance.delete(R.customer(agencyId, id)), "Couldn't delete the customer.");
export const addCustomerToTrip = (agencyId: string, id: string, groupId: string) =>
    call<unknown>(() => axiosInstance.post(R.customer_trips(agencyId, id), { group_id: groupId }), "Couldn't invite them to the trip.");
export const exportCustomers = (agencyId: string) => call<string>(() => axiosInstance.get(R.customers_export(agencyId), { responseType: "text" }), "Couldn't export the customers.");

// Branding
export const getBranding = (agencyId: string) => call<AgencyBranding>(() => axiosInstance.get(R.branding(agencyId)), "Couldn't load the branding.");
export const updateBranding = (agencyId: string, input: BrandingInput) => call<AgencyBranding>(() => axiosInstance.patch(R.branding(agencyId), input), "Couldn't save the branding.");
export const getDomainSetup = (agencyId: string) => call<CustomDomainSetup>(() => axiosInstance.get(R.branding_domain(agencyId)), "Couldn't load the domain setup.");
export const checkDomain = (agencyId: string) => call<CustomDomainSetup>(() => axiosInstance.post(R.branding_domain_check(agencyId)), "Couldn't check the domain.");
export const uploadLogo = (agencyId: string, file: File) => {
    const form = new FormData();
    form.append("logo", file);
    return call<AgencyBranding>(() => axiosInstance.post(R.branding_logo(agencyId), form, { headers: { "Content-Type": "multipart/form-data" } }), "Couldn't upload the logo.");
};
export const removeLogo = (agencyId: string) => call<AgencyBranding>(() => axiosInstance.delete(R.branding_logo(agencyId)), "Couldn't remove the logo.");

// Knowledge
export const getKnowledge = (agencyId: string, tripId?: string) => call<KnowledgeEntry[]>(() => axiosInstance.get(R.knowledge(agencyId), { params: { trip_id: tripId } }), "Couldn't load the notes.");
export const createKnowledge = (agencyId: string, input: KnowledgeInput) => call<KnowledgeEntry>(() => axiosInstance.post(R.knowledge(agencyId), input), "Couldn't save the note.");
export const updateKnowledge = (agencyId: string, id: string, input: Partial<KnowledgeInput>) =>
    call<KnowledgeEntry>(() => axiosInstance.patch(R.knowledge_entry(agencyId, id), input), "Couldn't save the note.");
export const deleteKnowledge = (agencyId: string, id: string) => call<{ deleted: boolean }>(() => axiosInstance.delete(R.knowledge_entry(agencyId, id)), "Couldn't delete the note.");

// Partners
export const getPartners = (agencyId: string, tripId?: string) => call<Partner[]>(() => axiosInstance.get(R.partners(agencyId), { params: { trip_id: tripId } }), "Couldn't load the partner places.");
export const createPartner = (agencyId: string, input: PartnerInput) => call<Partner>(() => axiosInstance.post(R.partners(agencyId), input), "Couldn't add the place.");
export const updatePartner = (agencyId: string, id: string, input: Partial<PartnerInput>) => call<Partner>(() => axiosInstance.patch(R.partner(agencyId, id), input), "Couldn't save the place.");
export const deletePartner = (agencyId: string, id: string) => call<{ deleted: boolean }>(() => axiosInstance.delete(R.partner(agencyId, id)), "Couldn't delete the place.");
export const getPartnerRequests = (agencyId: string, status?: PartnerRequestStatus) =>
    call<PartnerRequest[]>(() => axiosInstance.get(R.partner_requests(agencyId), { params: { status } }), "Couldn't load the requests.");
export const updatePartnerRequest = (agencyId: string, id: string, status: PartnerRequestStatus) =>
    call<PartnerRequest>(() => axiosInstance.patch(R.partner_request(agencyId, id), { status }), "Couldn't update the request.");

// Alerts
export const getAgencyAlerts = (agencyId: string, status: AlertStatus, tripId?: string, page = 1) =>
    call<Paginated<TripAlert>>(() => axiosInstance.get(R.alerts(agencyId), { params: { status, trip_id: tripId, page, limit: 50 } }), "Couldn't load the alerts.");
export const getTripAlerts = (tripId: string, status: AlertStatus) =>
    call<Paginated<TripAlert>>(() => axiosInstance.get(T.alerts(tripId), { params: { status, limit: 50 } }), "Couldn't load the alerts.");
export const resolveAlert = (id: string) => call<TripAlert>(() => axiosInstance.post(ApiRoutes.trip_alerts.resolve(id)), "Couldn't mark it handled.");
export const applyAlert = (id: string) => call<TripAlert>(() => axiosInstance.post(ApiRoutes.trip_alerts.apply(id)), "Couldn't apply the change.");

// Trip operations
export const updateTripSettings = (tripId: string, input: Partial<TripSettings>) => call<TripDetail>(() => axiosInstance.patch(T.settings(tripId), input), "Couldn't save the settings.");
export const getItinerary = (tripId: string) => call<ItineraryItem[]>(() => axiosInstance.get(T.itinerary(tripId)), "Couldn't load the itinerary.");
export const createItineraryItem = (tripId: string, input: ItineraryInput) => call<ItineraryItem>(() => axiosInstance.post(T.itinerary(tripId), input), "Couldn't add the entry.");
export const updateItineraryItem = (tripId: string, id: string, input: Partial<ItineraryInput>) =>
    call<ItineraryItem>(() => axiosInstance.patch(T.itinerary_item(tripId, id), input), "Couldn't save the entry.");
export const deleteItineraryItem = (tripId: string, id: string, notify: boolean) =>
    call<{ deleted: boolean }>(() => axiosInstance.delete(T.itinerary_item(tripId, id), { params: { notify } }), "Couldn't delete the entry.");
export const getAnnouncements = (tripId: string) => call<Announcement[]>(() => axiosInstance.get(T.announcements(tripId)), "Couldn't load the announcements.");
export const sendAnnouncement = (tripId: string, input: AnnouncementInput) =>
    call<Announcement & { sms_available: boolean }>(() => axiosInstance.post(T.announcements(tripId), input), "Couldn't send the announcement.");
export const getEmergencyCards = (tripId: string) => call<TravellerCard[]>(() => axiosInstance.get(T.emergency_cards(tripId)), "Couldn't load the emergency cards.");
