import { Loader } from "@googlemaps/js-api-loader";
import { environments } from "@/config/environments";

let loader: Loader | null = null;

export interface GoogleMapsLibs {
    maps: google.maps.MapsLibrary;
    marker: google.maps.MarkerLibrary;
}

let libsPromise: Promise<GoogleMapsLibs> | null = null;

/** Loads the Maps JavaScript API once (browser key: referrer-restricted, Maps JS only). */
export const loadGoogleMaps = (): Promise<GoogleMapsLibs> => {
    if (!libsPromise) {
        loader ??= new Loader({ apiKey: environments.GOOGLE_MAPS_API_KEY, version: "weekly" });
        libsPromise = Promise.all([loader.importLibrary("maps"), loader.importLibrary("marker")])
            .then(([maps, marker]) => ({ maps, marker }))
            .catch((error) => {
                libsPromise = null;
                throw error;
            });
    }
    return libsPromise;
};
