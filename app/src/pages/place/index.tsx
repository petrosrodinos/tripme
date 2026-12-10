import { useEffect, useRef, useState, type FC } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, ArrowLeft, Bookmark, Camera, Check, Compass, Heart, ListPlus, MessageCircle, MoreHorizontal, Navigation, Plus, Route, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CategoryBadge, SourceBadge } from "@/components/places/category-chip";
import { usePlaceDetails } from "@/features/places/hooks/use-places";
import type { PlaceDetails } from "@/features/places/interfaces/places.interfaces";
import { usePreferences } from "@/features/users/hooks/use-users";
import { useToggleFavorite } from "@/features/lists/hooks/use-favorite";
import { useUploadPlacePhoto } from "@/features/journal/hooks/use-journal";
import { useActiveLocation, LocationPermissions, useLocationStore } from "@/stores/location";
import { useExploreStore } from "@/stores/explore";
import { useMapStore } from "@/stores/map";
import { useSheetStore } from "@/stores/sheet";
import { usePhotoLookupStore } from "@/stores/photo-lookup";
import { MAX_ROUTE_STOPS, useActiveRouteStore } from "@/stores/active-route";
import { useOnline } from "@/hooks/use-online";
import { CONVERSATION_PARAM, PLACE_PARAM, Routes } from "@/routes/routes";
import { formatAgo, formatDistance, walkingMinutes } from "@/lib/format";
import { navigationUrl } from "@/lib/directions";
import { cn } from "@/lib/utils";
import { PhotoCarousel } from "./components/photo-carousel";
import { SummaryCard } from "./components/summary-card";
import { KeyFacts, PracticalInfo } from "./components/practical-info";
import { JournalSection } from "./components/journal-section";
import { SaveToListDialog } from "./components/save-to-list-dialog";
import { ConversationView, NEW_CONVERSATION } from "./components/conversation-view";

const LAYER = "place";

const backLabel = (pathname: string) =>
    pathname.startsWith(Routes.routes.root) ? "Route" : pathname.startsWith(Routes.saved.root) ? "Saved" : pathname.startsWith(Routes.profile.root) ? "Back" : "Nearby places";

/** Place sheet (§3.4): stacks over the current screen's panel; opened with `?place=<id>`. */
const PlacePanel: FC<{ placeId: string }> = ({ placeId }) => {
    const prefs = usePreferences();
    const active = useActiveLocation();
    const location = useLocation();
    const [searchParams, setSearchParams] = useSearchParams();
    const conversationParam = searchParams.get(CONVERSATION_PARAM);
    const { data: place, isLoading, error, refetch } = usePlaceDetails(placeId, prefs.language, active);
    const [initialQuestion, setInitialQuestion] = useState<string | null>(null);

    const close = () => {
        const next = new URLSearchParams(searchParams);
        next.delete(PLACE_PARAM);
        next.delete(CONVERSATION_PARAM);
        setSearchParams(next);
        if (useSheetStore.getState().snap === "full" && location.pathname === Routes.explore) useSheetStore.getState().setSnap("half");
    };
    const openConversation = (id: string, question?: string) => {
        if (question) setInitialQuestion(question);
        const next = new URLSearchParams(searchParams);
        next.set(CONVERSATION_PARAM, id);
        setSearchParams(next);
        if (window.matchMedia("(max-width: 767px)").matches) useSheetStore.getState().setSnap("full");
    };
    const closeConversation = () => {
        const next = new URLSearchParams(searchParams);
        next.delete(CONVERSATION_PARAM);
        setSearchParams(next);
    };

    // Esc: conversation → details → closed (§5.2).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== "Escape" || e.defaultPrevented) return;
            if (document.querySelector("[role=dialog][data-state=open], [role=menu]")) return;
            if (conversationParam) closeConversation();
            else close();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    // Keep the open place on the map even when it isn't in the current screen's results.
    useEffect(() => {
        if (!place) return;
        useMapStore.getState().setLayer(LAYER, {
            markers: [
                {
                    id: `place:${place.id}`,
                    placeId: place.id,
                    lat: place.lat,
                    lng: place.lng,
                    category: place.category,
                    label: place.name,
                    variant: "default",
                    favorite: place.user_state.is_favorite,
                    saved: !place.user_state.is_favorite && place.user_state.list_ids.length > 0,
                    visited: place.user_state.visited,
                },
            ],
        });
        const b = useMapStore.getState().viewport?.bounds;
        const inView = b && place.lat <= b.north && place.lat >= b.south && place.lng <= b.east && place.lng >= b.west;
        if (!inView) useMapStore.getState().panTo({ lat: place.lat, lng: place.lng }, 16);
    }, [place]);
    useEffect(() => () => useMapStore.getState().clearLayer(LAYER), []);

    if (isLoading)
        return (
            <div className="flex flex-col gap-3 px-4 pt-2 md:px-6 md:pt-6" aria-busy="true" aria-label="Loading place">
                <Skeleton className="h-7 w-2/3" />
                <Skeleton className="h-5 w-1/3" />
                <div className="mt-2 flex gap-2">
                    <Skeleton className="h-11 flex-1 rounded-full" />
                    <Skeleton className="h-11 flex-1 rounded-full" />
                </div>
                <Skeleton className="mt-3 aspect-[16/10] w-full rounded-[14px]" />
                <Skeleton className="mt-3 h-28 w-full rounded-[14px]" />
            </div>
        );

    if (error || !place)
        return (
            <div className="flex flex-col">
                <div className="flex justify-end px-3 pt-1 md:pt-4">
                    <Button variant="ghost" size="icon" aria-label="Close" onClick={close}>
                        <X />
                    </Button>
                </div>
                <EmptyState
                    icon={AlertTriangle}
                    title="Couldn't open this place"
                    description={error?.message ?? "It may no longer be available."}
                    action={
                        <Button variant="secondary" onClick={() => void refetch()}>
                            Try again
                        </Button>
                    }
                />
            </div>
        );

    if (conversationParam)
        return (
            <ConversationView
                place={place}
                lang={prefs.language}
                conversationId={conversationParam}
                initialQuestion={initialQuestion}
                onInitialQuestionUsed={() => setInitialQuestion(null)}
                onBack={closeConversation}
            />
        );

    return <PlaceDetailsView place={place} onClose={close} onOpenConversation={openConversation} backText={backLabel(location.pathname)} />;
};

interface PlaceDetailsViewProps {
    place: PlaceDetails;
    onClose: () => void;
    onOpenConversation: (id: string, question?: string) => void;
    backText: string;
}

const PlaceDetailsView: FC<PlaceDetailsViewProps> = ({ place, onClose, onOpenConversation, backText }) => {
    const prefs = usePreferences();
    const online = useOnline();
    const navigate = useNavigate();
    const position = useLocationStore((s) => s.position);
    const permission = useLocationStore((s) => s.permission);
    const toggleFavorite = useToggleFavorite();
    const [listsOpen, setListsOpen] = useState(false);
    const titleRef = useRef<HTMLHeadingElement>(null);
    const route = useActiveRouteStore();
    const lookup = usePhotoLookupStore();
    const uploadPhoto = useUploadPlacePhoto();
    const identified = lookup.placeId === place.id;
    const state = place.user_state;
    const snapshot = { place_id: place.id, name: place.name, category: place.category, lat: place.lat, lng: place.lng, thumbnail_url: place.photos[0]?.thumbnail_url ?? place.photos[0]?.url ?? null };
    const onRoute = route.active && location.pathname.startsWith(Routes.routes.root);
    const isStop = route.stops.some((s) => s.place_id === place.id);

    // Focus management: move focus to the title when a place opens (§5.6).
    useEffect(() => {
        titleRef.current?.focus({ preventScroll: true });
    }, [place.id]);

    // F toggles favorite (§5.2).
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key.toLowerCase() !== "f" || e.metaKey || e.ctrlKey || e.altKey) return;
            const t = e.target as HTMLElement;
            if (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) return;
            e.preventDefault();
            toggleFavorite(snapshot, state.is_favorite);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });

    const distance = place.distance_m;
    const directionsHref = navigationUrl({ lat: place.lat, lng: place.lng, googlePlaceId: place.google_place_id, name: place.name }, prefs.default_travel_mode, {
        origin: permission === LocationPermissions.GRANTED && position ? position : null,
    });

    const exploreAroundHere = () => {
        if (permission === LocationPermissions.GRANTED && position) useExploreStore.getState().setAreaCenter({ lat: place.lat, lng: place.lng });
        else useLocationStore.getState().setVirtual({ lat: place.lat, lng: place.lng, label: place.name });
        useExploreStore.getState().setQ("");
        navigate(Routes.explore);
    };

    const conversation = state.latest_conversation;

    return (
        <>
            <div className="hidden flex-none px-6 pb-1 pt-5 md:block">
                <div className="flex items-center justify-between">
                    <Button variant="ghost" onClick={onClose} className="-ml-2 gap-1.5 px-2">
                        <ArrowLeft className="size-[18px]" /> {backText}
                    </Button>
                    <Kbd>Esc</Kbd>
                </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-8 md:px-6">
                <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                        <h2 ref={titleRef} tabIndex={-1} className="place-title outline-none">
                            {place.name}
                        </h2>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                            <CategoryBadge category={place.category} />
                            {distance != null && (
                                <span className="caption text-muted-text tabular-nums">
                                    {formatDistance(distance, prefs.units)} away · {walkingMinutes(distance)} min walk
                                </span>
                            )}
                            {place.wikipedia_only && <SourceBadge />}
                            {place.offline && (
                                <span className="inline-flex items-center gap-1 caption text-info">
                                    <WifiOff className="size-3.5" /> Offline copy
                                </span>
                            )}
                        </div>
                    </div>
                    <Button variant="secondary" size="icon-sm" aria-label="Close" onClick={onClose} className="md:hidden">
                        <X />
                    </Button>
                </div>

                {identified && (
                    <div className="mt-3 flex items-center gap-2 rounded-md bg-info/10 px-3 py-2 text-sm text-ink">
                        <Camera className="size-4 flex-none text-info" />
                        <span className="flex-1">Identified from your photo</span>
                        {lookup.photo && online && (
                            <Button
                                size="sm"
                                variant="ghost"
                                loading={uploadPhoto.isPending}
                                onClick={() => uploadPhoto.mutate({ placeId: place.id, photo: lookup.photo! }, { onSuccess: () => lookup.clear() })}
                            >
                                Add photo to journal
                            </Button>
                        )}
                    </div>
                )}

                <div className="mt-3.5 flex flex-wrap gap-2">
                    <Button asChild className="flex-1">
                        <a href={directionsHref} target="_blank" rel="noreferrer">
                            <Navigation /> Directions
                        </a>
                    </Button>
                    <Button
                        variant="secondary"
                        className={cn("flex-1", state.is_favorite && "text-favorite")}
                        aria-pressed={state.is_favorite}
                        onClick={() => toggleFavorite(snapshot, state.is_favorite)}
                    >
                        <Heart className={cn(state.is_favorite && "fill-current")} /> {state.is_favorite ? "Saved" : "Save"}
                        <Kbd className="ml-0.5">F</Kbd>
                    </Button>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="secondary" size="icon" aria-label="More actions">
                                <MoreHorizontal />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuItem onSelect={() => setListsOpen(true)}>
                                <ListPlus /> Save to list…
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={exploreAroundHere}>
                                <Compass /> Explore around here
                            </DropdownMenuItem>
                            <DropdownMenuItem onSelect={() => navigate(`${Routes.routes.planner}?to=${place.id}`)}>
                                <Route /> Route to here
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                    {onRoute && (
                        <Button
                            variant="secondary"
                            className="basis-full"
                            disabled={!isStop && route.stops.length >= MAX_ROUTE_STOPS}
                            onClick={() => (isStop ? route.removeStop(place.id) : route.addStop(snapshot))}
                        >
                            {isStop ? (
                                <>
                                    <Check /> Added as a stop
                                </>
                            ) : route.stops.length >= MAX_ROUTE_STOPS ? (
                                `Up to ${MAX_ROUTE_STOPS} stops`
                            ) : (
                                <>
                                    <Plus /> Add as stop
                                </>
                            )}
                        </Button>
                    )}
                </div>

                {state.list_ids.length > (state.is_favorite ? 1 : 0) && (
                    <button type="button" onClick={() => setListsOpen(true)} className="mt-2.5 inline-flex items-center gap-1.5 text-sm text-muted-text hover:text-ink">
                        <Bookmark className="size-3.5" /> In {state.list_ids.length} list{state.list_ids.length === 1 ? "" : "s"}
                    </button>
                )}

                <PhotoCarousel photos={place.photos} category={place.category} name={place.name} />

                <SummaryCard place={place} lang={prefs.language} onAsk={(q) => onOpenConversation(conversation?.id ?? NEW_CONVERSATION, q)} />

                <button
                    type="button"
                    onClick={() => onOpenConversation(conversation?.id ?? NEW_CONVERSATION)}
                    className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-[14px] border border-hairline px-4 py-2.5 text-left hover:bg-surface-soft"
                >
                    <MessageCircle className="size-5 flex-none text-primary" />
                    <span className="min-w-0 flex-1">
                        <span className="block font-medium text-ink">{conversation ? "Continue conversation" : "Ask about this place"}</span>
                        <span className="block truncate caption text-muted-text">
                            {conversation
                                ? `${conversation.message_count} message${conversation.message_count === 1 ? "" : "s"} · ${formatAgo(conversation.last_message_at)}`
                                : "History, tips, tickets — answers with sources"}
                        </span>
                    </span>
                </button>

                <JournalSection place={place} />
                <PracticalInfo place={place} />
                <KeyFacts place={place} />

                <div className="mt-5 flex flex-wrap items-center gap-x-1.5 gap-y-1 caption text-muted-text">
                    {place.source_links.map((l, i) => (
                        <span key={l.url}>
                            {i > 0 && "· "}
                            <a href={l.url} target="_blank" rel="noreferrer" className="hover:underline">
                                {l.type === "GOOGLE_PLACES" ? "Place data © Google" : l.type === "WIKIPEDIA" ? `Wikipedia${l.license ? ` (${l.license})` : ""}` : "Facts from Wikidata"}
                            </a>
                        </span>
                    ))}
                </div>
            </div>
            <SaveToListDialog open={listsOpen} onOpenChange={setListsOpen} place={snapshot} />
        </>
    );
};

export default PlacePanel;
