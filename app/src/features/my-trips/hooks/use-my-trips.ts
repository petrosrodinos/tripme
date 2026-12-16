import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import * as api from "../services/my-trips.services";
import type { MyTrip, SosInput } from "../interfaces/my-trips.interfaces";
import type { TravellerProfileInput } from "@/features/agency-workspace/interfaces/workspace.interfaces";

/** Kept in the persisted cache: the itinerary, hotel and guides' phones work offline (spec §12.8). */
export const MY_TRIPS_KEY = ["my-trips"] as const;
export const myTripKey = (id: string) => ["my-trips", id] as const;
const questionsKey = (id: string) => ["my-trips", id, "questions"] as const;
const recapKey = (id: string) => ["my-trips", id, "recap"] as const;
export const EMERGENCY_CARD_KEY = ["emergency-card"] as const;

const offline = { gcTime: 30 * 86_400_000, staleTime: 30_000 };

export const useMyTrips = (enabled = true) => useQuery({ queryKey: MY_TRIPS_KEY, queryFn: api.getMyTrips, enabled, ...offline });

/** Refreshed every minute while open, and when the app comes back to the foreground, so changes show up live. */
export const useMyTrip = (id: string) => useQuery({ queryKey: myTripKey(id), queryFn: () => api.getMyTrip(id), enabled: !!id, refetchInterval: 60_000, ...offline });

export const useTripRecap = (id: string) => useQuery({ queryKey: recapKey(id), queryFn: () => api.getTripRecap(id), enabled: !!id, ...offline });

export const useTripQuestions = (id: string) => useQuery({ queryKey: questionsKey(id), queryFn: () => api.getTripQuestions(id), enabled: !!id, ...offline });

export const useAskTripGuide = (id: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (question: string) => api.askTripGuide(id, question),
        onSuccess: (q) => qc.setQueryData(questionsKey(id), (old: Awaited<ReturnType<typeof api.getTripQuestions>> | undefined) => [...(old ?? []), q]),
        onError: (e: Error) => toast({ title: "Couldn't ask the guide", description: e.message, variant: "error" }),
    });
};

const patchTrip = (qc: ReturnType<typeof useQueryClient>, id: string, patch: (t: MyTrip) => MyTrip) => qc.setQueryData(myTripKey(id), (t: MyTrip | undefined) => (t ? patch(t) : t));

export const useSos = (id: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ cancel, input }: { cancel?: boolean; input?: SosInput }) => (cancel ? api.cancelSos(id) : api.sendSos(id, input ?? {})),
        onSuccess: (_r, { cancel }) => {
            patchTrip(qc, id, (t) => ({ ...t, open_sos: cancel ? null : { id: "pending", created_at: new Date().toISOString() } }));
            void qc.invalidateQueries({ queryKey: myTripKey(id) });
            toast(cancel ? { title: "SOS cancelled", description: "Your guide knows you're OK.", duration: 3000 } : { title: "SOS sent", description: "Your guide and the agency have been alerted.", duration: 5000 });
        },
        onError: (e: Error) => toast({ title: "SOS not sent", description: `${e.message} Call 112 if you are in danger.`, variant: "error" }),
    });
};

export const usePartnerRequest = (id: string) => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: ({ partnerId, cancel, note }: { partnerId: string; cancel?: boolean; note?: string }) => (cancel ? api.cancelPartnerRequest(id, partnerId) : api.requestPartner(id, partnerId, note)),
        onSuccess: (_r, { partnerId, cancel, note }) => {
            patchTrip(qc, id, (t) => ({ ...t, partners: t.partners.map((p) => (p.id === partnerId ? { ...p, my_request: cancel ? { status: "CANCELLED", note: null } : { status: "REQUESTED", note: note ?? null } } : p)) }));
            void qc.invalidateQueries({ queryKey: myTripKey(id) });
            toast({ title: cancel ? "Request cancelled" : "Request sent", description: cancel ? undefined : "The agency confirms it with you.", duration: 3000 });
        },
        onError: (e: Error) => toast({ title: "Couldn't send the request", description: e.message, variant: "error" }),
    });
};

export const useMyEmergencyCard = () => useQuery({ queryKey: EMERGENCY_CARD_KEY, queryFn: api.getMyEmergencyCard, ...offline });

export const useSaveEmergencyCard = () => {
    const qc = useQueryClient();
    return useMutation({
        mutationFn: (input: TravellerProfileInput) => api.saveMyEmergencyCard(input),
        onSuccess: (card) => {
            qc.setQueryData(EMERGENCY_CARD_KEY, card);
            void qc.invalidateQueries({ queryKey: MY_TRIPS_KEY });
            toast({ title: "Emergency card saved", duration: 2000 });
        },
    });
};

/** A custom domain's agency branding (before sign-in too). */
export const useHostBranding = (host: string | null) =>
    useQuery({ queryKey: ["host-branding", host], queryFn: () => api.getBrandingByHost(host!), enabled: !!host, staleTime: 3_600_000, gcTime: 7 * 86_400_000, retry: 1 });
