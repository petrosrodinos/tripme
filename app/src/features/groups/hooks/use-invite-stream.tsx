import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { streamSse } from "@/lib/sse";
import { ApiRoutes } from "@/config/api/routes";
import { ApiError } from "@/config/api/axios";
import { toast } from "@/hooks/use-toast";
import { useOnline } from "@/hooks/use-online";
import { ToastAction } from "@/components/ui/toast";
import { Routes } from "@/routes/routes";
import { useAuthStore } from "@/stores/auth";
import { GROUPS_KEY, MY_INVITES_KEY } from "./use-groups";
import { InviteStreamEvents, type InvitesUpdatedEvent } from "../interfaces/groups.interfaces";

const MAX_BACKOFF_MS = 30_000;

/**
 * Keeps the user's group invites live over GET /invites/stream: a new invite (or a cancelled one)
 * shows up without a refresh, with a heads-up toast for new ones. Reconnects with backoff; paused
 * while the app is hidden or offline. On reconnect the list is refetched, so nothing missed while
 * disconnected is lost.
 */
export const useInviteStream = () => {
    const qc = useQueryClient();
    const navigate = useNavigate();
    // A ref, so a route change (new `navigate`) does not reconnect the stream.
    const navigateRef = useRef(navigate);
    navigateRef.current = navigate;
    const online = useOnline();
    const signedIn = useAuthStore((s) => !!s.user);

    useEffect(() => {
        if (!signedIn || !online) return;
        let controller: AbortController | null = null;
        let retry: ReturnType<typeof setTimeout> | null = null;
        let attempt = 0;
        let stopped = false;
        let connectedBefore = false;

        const refresh = () => {
            void qc.invalidateQueries({ queryKey: MY_INVITES_KEY, exact: true });
            void qc.invalidateQueries({ queryKey: GROUPS_KEY, exact: true });
        };

        const onEvent = ({ event, data }: { event: string; data: unknown }) => {
            attempt = 0;
            if (event !== InviteStreamEvents.INVITES_UPDATED) return;
            refresh();
            const received = (data as InvitesUpdatedEvent | null)?.received;
            if (received) {
                toast({
                    title: `Invite to ${received.group_name}`,
                    description: received.invited_by ? `${received.invited_by} invited you to their travel group.` : "You've been invited to a travel group.",
                    action: (
                        <ToastAction altText="View invite" onClick={() => navigateRef.current(Routes.groups.root)}>
                            View
                        </ToastAction>
                    ),
                });
            }
        };

        const connect = () => {
            if (stopped || document.hidden) return;
            const own = new AbortController();
            controller = own;
            // Catch up on anything that changed while the stream was down.
            if (connectedBefore) refresh();
            connectedBefore = true;
            streamSse(ApiRoutes.invites.stream, { signal: own.signal, onEvent })
                .catch((error: unknown) => {
                    // Signed out: nothing to reconnect to.
                    if (error instanceof ApiError && error.status === 401) stopped = true;
                })
                .finally(() => {
                    if (controller === own) controller = null;
                    if (stopped || own.signal.aborted) return;
                    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** attempt++);
                    retry = setTimeout(connect, delay);
                });
        };

        const disconnect = () => {
            if (retry) clearTimeout(retry);
            retry = null;
            controller?.abort();
            controller = null;
        };

        const onVisibility = () => {
            if (document.hidden) disconnect();
            else if (!controller) {
                attempt = 0;
                connect();
            }
        };

        connect();
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            stopped = true;
            disconnect();
            document.removeEventListener("visibilitychange", onVisibility);
        };
    }, [signedIn, online, qc]);
};
