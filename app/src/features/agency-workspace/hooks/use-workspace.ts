import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { tripKey } from "@/features/agencies/hooks/use-agencies";
import type { TripDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import * as api from "../services/workspace.services";
import type {
    AlertStatus,
    AnnouncementInput,
    BrandingInput,
    CustomerFilter,
    CustomerInput,
    ItineraryInput,
    KnowledgeInput,
    PartnerInput,
    PartnerRequestStatus,
    TripSettings,
} from "../interfaces/workspace.interfaces";

/** Staff data: excluded from the persisted offline cache (see App.tsx). */
const WS = "agency-ws";
export const overviewKey = (agencyId: string) => [WS, "overview", agencyId] as const;
export const customersKey = (agencyId: string) => [WS, "customers", agencyId] as const;
export const customerKey = (agencyId: string, id: string) => [WS, "customers", agencyId, "one", id] as const;
export const brandingKey = (agencyId: string) => [WS, "branding", agencyId] as const;
export const domainKey = (agencyId: string) => [WS, "domain", agencyId] as const;
export const knowledgeKey = (agencyId: string, tripId?: string) => [WS, "knowledge", agencyId, tripId ?? "agency"] as const;
export const partnersKey = (agencyId: string) => [WS, "partners", agencyId] as const;
export const requestsKey = (agencyId: string) => [WS, "requests", agencyId] as const;
export const alertsKey = (agencyId: string) => [WS, "alerts", agencyId] as const;
export const tripAlertsKey = (tripId: string) => [WS, "trip-alerts", tripId] as const;
export const itineraryKey = (tripId: string) => [WS, "itinerary", tripId] as const;
export const announcementsKey = (tripId: string) => [WS, "announcements", tripId] as const;
export const cardsKey = (tripId: string) => [WS, "cards", tripId] as const;

const errorToast = (title: string) => (error: Error) => toast({ title, description: error.message, variant: "error" });
const saved = (title: string) => toast({ title, duration: 2000 });

/** Refreshed every minute: alerts and meeting headcounts move. */
export const useOverview = (agencyId: string) =>
    useQuery({ queryKey: overviewKey(agencyId), queryFn: () => api.getOverview(agencyId), enabled: !!agencyId, refetchInterval: 60_000, staleTime: 15_000 });

// ───────────── CRM ─────────────

export const useCustomers = (agencyId: string, f: CustomerFilter) =>
    useQuery({ queryKey: [...customersKey(agencyId), f], queryFn: () => api.getCustomers(agencyId, f), enabled: !!agencyId, placeholderData: keepPreviousData, staleTime: 15_000 });

export const useCustomer = (agencyId: string, id: string) => useQuery({ queryKey: customerKey(agencyId, id), queryFn: () => api.getCustomer(agencyId, id), enabled: !!agencyId && !!id });

export const useSaveCustomer = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, input }: { id?: string; input: CustomerInput }) => (id ? api.updateCustomer(agencyId, id, input) : api.createCustomer(agencyId, input)),
        onSuccess: (c, { id }) => {
            qc.setQueryData(customerKey(agencyId, c.id), c);
            void qc.invalidateQueries({ queryKey: customersKey(agencyId) });
            saved(id ? "Customer saved" : "Customer added");
        },
    });
};

export const useDeleteCustomer = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.deleteCustomer(agencyId, id),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: customersKey(agencyId) });
            saved("Customer deleted");
        },
        onError: errorToast("Could not delete the customer"),
    });
};

export const useAddCustomerToTrip = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, groupId }: { id: string; groupId: string; tripId: string }) => api.addCustomerToTrip(agencyId, id, groupId),
        onSuccess: (_r, { id, tripId }) => {
            void qc.invalidateQueries({ queryKey: customerKey(agencyId, id) });
            void qc.invalidateQueries({ queryKey: customersKey(agencyId) });
            void qc.invalidateQueries({ queryKey: tripKey(tripId) });
            toast({ title: "Invite sent", description: "They join the group from the email, text or app notification.", duration: 3000 });
        },
    });
};

// ───────────── Branding ─────────────

export const useBranding = (agencyId: string) => useQuery({ queryKey: brandingKey(agencyId), queryFn: () => api.getBranding(agencyId), enabled: !!agencyId });

const useStoreBranding = (agencyId: string) => {
    const qc = useQueryClient();
    return (b: Awaited<ReturnType<typeof api.getBranding>>) => {
        qc.setQueryData(brandingKey(agencyId), b);
        void qc.invalidateQueries({ queryKey: ["my-trips"] });
    };
};

export const useUpdateBranding = (agencyId: string) => {
    const qc = useQueryClient();
    const store = useStoreBranding(agencyId);
    return useMutation({
        mutationFn: (input: BrandingInput) => api.updateBranding(agencyId, input),
        onSuccess: (b) => {
            store(b);
            // A new domain starts verification over (the API checks it at once).
            void qc.invalidateQueries({ queryKey: domainKey(agencyId) });
            saved("Branding saved");
        },
    });
};

/**
 * The custom domain's DNS setup. The API polls DNS by itself; while the domain isn't live this re-reads
 * the status every 20 s, so the page turns green without a reload.
 */
export const useDomainSetup = (agencyId: string) =>
    useQuery({
        queryKey: domainKey(agencyId),
        queryFn: () => api.getDomainSetup(agencyId),
        enabled: !!agencyId,
        refetchInterval: (q) => (q.state.data && ["pending", "connecting"].includes(q.state.data.status) ? 20_000 : false),
        refetchIntervalInBackground: false,
    });

export const useCheckDomain = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: () => api.checkDomain(agencyId),
        onSuccess: (d) => qc.setQueryData(domainKey(agencyId), d),
        onError: errorToast("Could not check the domain"),
    });
};

export const useLogo = (agencyId: string) => {
    const store = useStoreBranding(agencyId);
    return useMutation({
        mutationFn: (file: File | null) => (file ? api.uploadLogo(agencyId, file) : api.removeLogo(agencyId)),
        onSuccess: (b, file) => {
            store(b);
            saved(file ? "Logo uploaded" : "Logo removed");
        },
        onError: errorToast("Could not change the logo"),
    });
};

// ───────────── Knowledge ─────────────

export const useKnowledge = (agencyId: string, tripId?: string) => useQuery({ queryKey: knowledgeKey(agencyId, tripId), queryFn: () => api.getKnowledge(agencyId, tripId), enabled: !!agencyId });

export const useSaveKnowledge = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, input }: { id?: string; input: KnowledgeInput }) => (id ? api.updateKnowledge(agencyId, id, input) : api.createKnowledge(agencyId, input)),
        onSuccess: (_e, { id }) => {
            void qc.invalidateQueries({ queryKey: [WS, "knowledge", agencyId] });
            saved(id ? "Note saved" : "Note added");
        },
    });
};

export const useDeleteKnowledge = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.deleteKnowledge(agencyId, id),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: [WS, "knowledge", agencyId] });
            saved("Note deleted");
        },
        onError: errorToast("Could not delete the note"),
    });
};

// ───────────── Partners ─────────────

export const usePartners = (agencyId: string) => useQuery({ queryKey: partnersKey(agencyId), queryFn: () => api.getPartners(agencyId), enabled: !!agencyId });

export const useSavePartner = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, input }: { id?: string; input: Partial<PartnerInput> }) => (id ? api.updatePartner(agencyId, id, input) : api.createPartner(agencyId, input as PartnerInput)),
        onSuccess: (_p, { id }) => {
            void qc.invalidateQueries({ queryKey: partnersKey(agencyId) });
            saved(id ? "Place saved" : "Place added");
        },
    });
};

export const useDeletePartner = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (id: string) => api.deletePartner(agencyId, id),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: partnersKey(agencyId) });
            void qc.invalidateQueries({ queryKey: requestsKey(agencyId) });
            saved("Place deleted");
        },
        onError: errorToast("Could not delete the place"),
    });
};

export const usePartnerRequests = (agencyId: string, enabled = true) =>
    useQuery({ queryKey: requestsKey(agencyId), queryFn: () => api.getPartnerRequests(agencyId), enabled: !!agencyId && enabled, refetchInterval: 60_000 });

export const useUpdatePartnerRequest = (agencyId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, status }: { id: string; status: PartnerRequestStatus }) => api.updatePartnerRequest(agencyId, id, status),
        onSuccess: (r) => {
            void qc.invalidateQueries({ queryKey: requestsKey(agencyId) });
            void qc.invalidateQueries({ queryKey: overviewKey(agencyId) });
            saved(r.status === "CONFIRMED" ? "Confirmed — the traveller is notified" : "Declined — the traveller is notified");
        },
        onError: errorToast("Could not update the request"),
    });
};

// ───────────── Alerts ─────────────

export const useAgencyAlerts = (agencyId: string, status: AlertStatus) =>
    useQuery({ queryKey: [...alertsKey(agencyId), status], queryFn: () => api.getAgencyAlerts(agencyId, status), enabled: !!agencyId, refetchInterval: 30_000 });

export const useTripAlerts = (tripId: string, status: AlertStatus) =>
    useQuery({ queryKey: [...tripAlertsKey(tripId), status], queryFn: () => api.getTripAlerts(tripId, status), enabled: !!tripId, refetchInterval: 30_000 });

export const useAlertAction = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, action }: { id: string; action: "resolve" | "apply" }) => (action === "apply" ? api.applyAlert(id) : api.resolveAlert(id)),
        onSuccess: (a, { action }) => {
            void qc.invalidateQueries({ queryKey: [WS, "alerts"] });
            void qc.invalidateQueries({ queryKey: [WS, "trip-alerts"] });
            void qc.invalidateQueries({ queryKey: [WS, "overview"] });
            if (action === "apply") void qc.invalidateQueries({ queryKey: itineraryKey(a.trip.id) });
            saved(action === "apply" ? "Plan changed — travellers are notified" : "Marked as handled");
        },
        onError: (e: Error, { action }) => {
            void qc.invalidateQueries({ queryKey: [WS, "alerts"] });
            void qc.invalidateQueries({ queryKey: [WS, "trip-alerts"] });
            errorToast(action === "apply" ? "Could not change the plan" : "Could not mark it handled")(e);
        },
    });
};

// ───────────── Trip operations ─────────────

export const useUpdateTripSettings = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ tripId, input }: { tripId: string; input: Partial<TripSettings> }) => api.updateTripSettings(tripId, input),
        onSuccess: (trip: TripDetail) => {
            qc.setQueryData(tripKey(trip.id), trip);
            saved("Trip settings saved");
        },
    });
};

export const useItinerary = (tripId: string) => useQuery({ queryKey: itineraryKey(tripId), queryFn: () => api.getItinerary(tripId), enabled: !!tripId });

export const useSaveItineraryItem = (tripId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, input }: { id?: string; input: ItineraryInput }) => (id ? api.updateItineraryItem(tripId, id, input) : api.createItineraryItem(tripId, input)),
        onSuccess: (_i, { id, input }) => {
            void qc.invalidateQueries({ queryKey: itineraryKey(tripId) });
            saved(`${id ? "Entry saved" : "Entry added"}${input.notify === false ? "" : " — travellers are notified"}`);
        },
    });
};

export const useDeleteItineraryItem = (tripId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ id, notify }: { id: string; notify: boolean }) => api.deleteItineraryItem(tripId, id, notify),
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: itineraryKey(tripId) });
            saved("Entry deleted");
        },
        onError: errorToast("Could not delete the entry"),
    });
};

export const useAnnouncements = (tripId: string) => useQuery({ queryKey: announcementsKey(tripId), queryFn: () => api.getAnnouncements(tripId), enabled: !!tripId });

export const useSendAnnouncement = (tripId: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (input: AnnouncementInput) => api.sendAnnouncement(tripId, input),
        onSuccess: (a, input) => {
            void qc.invalidateQueries({ queryKey: announcementsKey(tripId) });
            const sms = input.sms_fallback ? (a.sms_available ? ` · ${a.sms_sent} by SMS` : " · SMS isn't set up") : "";
            toast({ title: "Announcement sent", description: `${a.push_sent} of ${a.recipients} got the notification${sms}.`, duration: 4000 });
        },
    });
};

export const useEmergencyCards = (tripId: string, enabled: boolean) =>
    useQuery({ queryKey: cardsKey(tripId), queryFn: () => api.getEmergencyCards(tripId), enabled: !!tripId && enabled, retry: false, gcTime: 0 });
