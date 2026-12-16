import axiosInstance, { toApiError } from "@/config/api/axios";
import { ApiRoutes } from "@/config/api/routes";
import type { AgencyBranding, TravellerProfile, TravellerProfileInput } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import type { MyTrip, MyTripSummary, SosInput, TripQuestion, TripRecap } from "../interfaces/my-trips.interfaces";

const call = async <T>(request: () => Promise<{ data: T }>, fallback: string): Promise<T> => {
    try {
        return (await request()).data;
    } catch (error) {
        throw toApiError(error, fallback);
    }
};

const R = ApiRoutes.my_trips;

export const getMyTrips = () => call<MyTripSummary[]>(() => axiosInstance.get(R.prefix), "Couldn't load your trips.");
export const getMyTrip = (id: string) => call<MyTrip>(() => axiosInstance.get(R.detail(id)), "Couldn't load the trip.");
export const getTripRecap = (id: string) => call<TripRecap>(() => axiosInstance.get(R.recap(id)), "Couldn't load the recap.");
export const sendSos = (id: string, input: SosInput) => call<unknown>(() => axiosInstance.post(R.sos(id), input), "Couldn't send the SOS.");
export const cancelSos = (id: string) => call<{ cancelled: number }>(() => axiosInstance.delete(R.sos(id)), "Couldn't cancel the SOS.");
export const getTripQuestions = (id: string) => call<TripQuestion[]>(() => axiosInstance.get(R.questions(id)), "Couldn't load your questions.");
export const askTripGuide = (id: string, question: string) => call<TripQuestion>(() => axiosInstance.post(R.questions(id), { question }, { timeout: 60_000 }), "Couldn't ask the guide.");
export const requestPartner = (id: string, partnerId: string, note?: string) =>
    call<{ booking_url: string | null }>(() => axiosInstance.post(R.partner_request(id, partnerId), { note: note || null }), "Couldn't send the request.");
export const cancelPartnerRequest = (id: string, partnerId: string) => call<unknown>(() => axiosInstance.delete(R.partner_request(id, partnerId)), "Couldn't cancel the request.");
export const getMyEmergencyCard = () => call<TravellerProfile>(() => axiosInstance.get(R.emergency_card), "Couldn't load your emergency card.");
export const saveMyEmergencyCard = (input: TravellerProfileInput) => call<TravellerProfile>(() => axiosInstance.put(R.emergency_card, input), "Couldn't save your emergency card.");
export const getBrandingByHost = (host: string) => call<{ branding: AgencyBranding | null }>(() => axiosInstance.get(R.branding, { params: { host } }), "Couldn't load the branding.");
