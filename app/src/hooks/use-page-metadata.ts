import { useEffect } from "react";

interface UsePageMetadataOptions {
    title?: string;
    iconUrl?: string;
}

export const usePageMetadata = ({ title, iconUrl }: UsePageMetadataOptions) => {
    useEffect(() => {
        // An agency's app name replaces TripMe while its branding is on (see use-apply-branding).
        const app = () => document.documentElement.dataset.brand ?? "TripMe";
        if (title) {
            document.title = `${title} · ${app()}`;
        }
        return () => {
            if (title) {
                document.title = app();
            }
        };
    }, [title]);

    useEffect(() => {
        if (iconUrl) {
            let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
            if (!link) {
                link = document.createElement("link");
                link.rel = "icon";
                document.getElementsByTagName("head")[0].appendChild(link);
            }
            link.href = iconUrl;
        }
    }, [iconUrl]);
};

