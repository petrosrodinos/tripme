import { toast } from "@/hooks/use-toast";

/** Native share sheet (WhatsApp, SMS…) when available, otherwise copies the link. */
export const shareInviteLink = async (url: string, groupName: string) => {
    const text = `Join my travel group “${groupName}” on TripMe to see each other on the map.`;
    if (navigator.share) {
        try {
            await navigator.share({ title: `Join ${groupName} on TripMe`, text, url });
            return;
        } catch (error) {
            if ((error as Error).name === "AbortError") return;
        }
    }
    await copyInviteLink(url);
};

export const copyInviteLink = async (url: string) => {
    try {
        await navigator.clipboard.writeText(url);
        toast({ title: "Link copied", description: "Paste it in a message to invite them.", duration: 2500 });
    } catch {
        toast({ title: "Couldn't copy the link", description: url, variant: "error" });
    }
};
