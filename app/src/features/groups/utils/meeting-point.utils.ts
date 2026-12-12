import type { LatLng } from "@/features/places/interfaces/places.interfaces";
import type { TravelMode } from "@/features/users/interfaces/users.interfaces";
import { navigationUrl } from "@/lib/directions";
import { getActiveRouteStoreState, RouteViews } from "@/stores/active-route";
import type { MeetingPoint } from "../interfaces/groups.interfaces";

/** Turn-by-turn navigation to the meeting point in Google / Apple Maps. */
export const meetingPointNavigationUrl = (point: MeetingPoint, mode: TravelMode, origin: LatLng | null) =>
    navigationUrl({ lat: point.lat, lng: point.lng, googlePlaceId: point.google_place_id, name: point.name }, mode, { origin });

/**
 * Opens TripMe's route planner towards the meeting point (from the user's location), like
 * "Route to here" on a place. With a location the route is computed straight away.
 */
export const planRouteToMeetingPoint = (point: MeetingPoint, location: LatLng | null) => {
    const st = getActiveRouteStoreState();
    st.reset();
    st.patchPlanner({
        destination: {
            type: "place",
            label: point.name,
            lat: point.lat,
            lng: point.lng,
            ...(point.place_id ? { place_id: point.place_id } : {}),
            ...(point.google_place_id ? { google_place_id: point.google_place_id } : {}),
        },
        ...(location ? { anchor: { lat: location.lat, lng: location.lng }, view: RouteViews.RESULT } : {}),
    });
    st.setActive(!!location);
};
