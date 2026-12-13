import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, type FC, type PointerEvent as ReactPointerEvent } from "react";
import { Outlet, useLocation, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, List } from "lucide-react";
import { NavBar } from "./nav-bar";
import { MapOverlayContext } from "./sheet-context";
import { MapView } from "@/components/map/map-view";
import { useSheetStore, type SheetSnap } from "@/stores/sheet";
import { useIsMobile, useIsTablet } from "@/hooks/use-mobile";
import { useLocationTracking } from "@/hooks/use-location-tracking";
import { useShareLocation } from "@/features/groups/hooks/use-share-location";
import { useInviteStream } from "@/features/groups/hooks/use-invite-stream";
import { useGroupMapLayer } from "@/features/groups/hooks/use-group-map-layer";
import { useTripMapLayer } from "@/features/my-trips/hooks/use-trip-map-layer";
import { useActiveBranding, useApplyBranding } from "@/features/my-trips/hooks/use-apply-branding";
import { PLACE_PARAM } from "@/routes/routes";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { AppBanners } from "./app-banners";
import { PermissionHelpDialog } from "@/components/permissions/permission-help-dialog";

const PlacePanel = lazy(() => import("@/pages/place"));

const PEEK = 148;

const snapHeight = (snap: SheetSnap, viewport: number, nav: number) =>
    ({ peek: PEEK, half: Math.round(viewport * 0.5), full: viewport - nav - 56, page: viewport - nav })[snap];

/**
 * App frame (DESIGN.MD): map is the hero. Phones get a bottom tab bar and a draggable bottom
 * sheet with peek / half / full snaps; tablets and desktops a nav rail, a 400 px side panel and
 * the map. Place details stack over the current screen's panel content.
 */
const AppShell: FC = () => {
    useLocationTracking();
    useShareLocation();
    useInviteStream();
    useGroupMapLayer();
    useTripMapLayer();
    useApplyBranding(useActiveBranding());
    const isMobile = useIsMobile();
    const isTablet = useIsTablet();
    const snap = useSheetStore((s) => s.snap);
    const setSnap = useSheetStore((s) => s.setSnap);
    const collapsed = useSheetStore((s) => s.panelCollapsed);
    const setCollapsed = useSheetStore((s) => s.setPanelCollapsed);
    const [searchParams] = useSearchParams();
    const placeId = searchParams.get(PLACE_PARAM);
    const location = useLocation();

    const rootRef = useRef<HTMLDivElement>(null);
    const [overlayNode, setOverlayNode] = useState<HTMLDivElement | null>(null);
    const [viewport, setViewportH] = useState(() => window.innerHeight);
    const [navH, setNavH] = useState(0);
    const [drag, setDrag] = useState<number | null>(null);
    const dragStart = useRef<{ y: number; h: number } | null>(null);

    useLayoutEffect(() => {
        const measure = () => {
            setViewportH(window.visualViewport?.height ?? window.innerHeight);
            const nav = rootRef.current?.querySelector<HTMLElement>("[data-nav]");
            setNavH(isMobile && nav ? nav.offsetHeight : 0);
        };
        measure();
        window.addEventListener("resize", measure);
        window.visualViewport?.addEventListener("resize", measure);
        return () => {
            window.removeEventListener("resize", measure);
            window.visualViewport?.removeEventListener("resize", measure);
        };
    }, [isMobile]);

    const sheetH = isMobile ? (drag ?? snapHeight(snap, viewport, navH)) : 0;

    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        root.style.setProperty("--nav-h", `${navH}px`);
        root.style.setProperty("--sheet-h", `${sheetH}px`);
        document.documentElement.style.setProperty("--toast-offset", isMobile ? `${navH + (snap === "page" || snap === "full" ? 0 : sheetH) + 12}px` : "24px");
    }, [navH, sheetH, isMobile, snap]);

    // Collapsing the tablet panel or moving between screens never leaves a stale drag.
    useEffect(() => setDrag(null), [location.pathname]);

    const onPointerDown = useCallback(
        (e: ReactPointerEvent<HTMLDivElement>) => {
            if (!isMobile) return;
            dragStart.current = { y: e.clientY, h: snapHeight(snap, viewport, navH) };
            (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
        },
        [isMobile, snap, viewport, navH],
    );
    const onPointerMove = useCallback(
        (e: ReactPointerEvent<HTMLDivElement>) => {
            if (!dragStart.current) return;
            const h = Math.min(viewport - navH, Math.max(96, dragStart.current.h + (dragStart.current.y - e.clientY)));
            setDrag(h);
        },
        [viewport, navH],
    );
    const onPointerUp = useCallback(
        (e: ReactPointerEvent<HTMLDivElement>) => {
            const start = dragStart.current;
            dragStart.current = null;
            if (!start) return;
            const moved = start.y - e.clientY;
            setDrag(null);
            if (Math.abs(moved) < 6) {
                // A tap on the handle toggles between peek and half.
                setSnap(snap === "peek" ? "half" : snap === "half" ? "full" : "half");
                return;
            }
            const h = start.h + moved;
            const options: SheetSnap[] = snap === "page" ? ["page", "half", "peek"] : ["peek", "half", "full"];
            const nearest = options.reduce((best, s) => (Math.abs(snapHeight(s, viewport, navH) - h) < Math.abs(snapHeight(best, viewport, navH) - h) ? s : best), options[0]);
            setSnap(nearest);
        },
        [setSnap, snap, viewport, navH],
    );

    const panelHidden = isTablet && collapsed;

    return (
        <MapOverlayContext.Provider value={overlayNode}>
        <div ref={rootRef} className="fixed inset-0 flex overflow-clip bg-canvas text-ink">
            <NavBar />

            <aside
                aria-label="Panel"
                className={cn(
                    "z-30 flex min-h-0 flex-col bg-canvas",
                    "absolute inset-x-0 bottom-[var(--nav-h)] h-[var(--sheet-h)] rounded-t-xl shadow-sheet",
                    drag == null && "transition-[height] duration-[280ms] ease-standard",
                    snap === "page" && "rounded-none shadow-none pt-safe",
                    "md:relative md:inset-auto md:bottom-auto md:h-auto md:w-[360px] md:flex-none md:rounded-none md:pt-0 md:shadow-panel lg:w-[400px] 2xl:w-[440px]",
                    panelHidden && "md:hidden",
                )}
            >
                {isMobile && (
                    <div
                        className="flex-none cursor-grab touch-none select-none pb-3 pt-3"
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                        role="separator"
                        aria-label="Drag to resize"
                    >
                        <div className={cn("mx-auto h-1 w-9 rounded-full bg-hairline dark:bg-[#4a4741]", snap === "page" && "invisible h-0")} />
                    </div>
                )}
                <div className={cn("flex min-h-0 flex-1 flex-col", placeId && "hidden")}>
                    <Outlet />
                </div>
                {placeId && (
                    <Suspense fallback={<PanelSkeleton />}>
                        <PlacePanel placeId={placeId} />
                    </Suspense>
                )}
                {isTablet && !panelHidden && (
                    <button
                        type="button"
                        onClick={() => setCollapsed(true)}
                        aria-label="Hide panel"
                        className="absolute -right-6 top-1/2 z-10 grid h-12 w-6 -translate-y-1/2 place-items-center rounded-r-md border border-l-0 border-hairline bg-canvas text-muted-text"
                    >
                        <ChevronLeft className="size-4" />
                    </button>
                )}
            </aside>

            <section aria-label="Map" className="absolute inset-0 overflow-hidden md:relative md:flex-1">
                <MapView />
                <div ref={setOverlayNode} className="pointer-events-none absolute inset-0 z-10 [&>*]:pointer-events-auto" />
                {isTablet && panelHidden && (
                    <button
                        type="button"
                        onClick={() => setCollapsed(false)}
                        className="absolute left-4 top-4 z-20 flex h-10 items-center gap-2 rounded-full bg-ink px-4 text-sm font-medium text-canvas shadow-raised"
                    >
                        <List className="size-4" /> Show list <ChevronRight className="size-4" />
                    </button>
                )}
            </section>

            <AppBanners />
            <PermissionHelpDialog />
        </div>
        </MapOverlayContext.Provider>
    );
};

const PanelSkeleton: FC = () => (
    <div className="flex flex-col gap-3 p-6">
        <Skeleton className="h-7 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="mt-4 aspect-[16/10] w-full rounded-lg" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
    </div>
);

export default AppShell;
