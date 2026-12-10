import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MessagesSquare, MoreHorizontal, Search, Trash2, WifiOff, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PlaceRow } from "@/components/places/place-row";
import { useSheetSnap } from "@/components/layout/sheet-context";
import { useConversations, useDeleteAllConversations, useDeleteConversation } from "@/features/conversations/hooks/use-conversations";
import type { ConversationListItem } from "@/features/conversations/interfaces/conversations.interfaces";
import { getPlaceCategoryLabel } from "@/config/constants/dropdowns/places/place-category-form.options";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useOnline } from "@/hooks/use-online";
import { formatAgo } from "@/lib/format";
import { CONVERSATION_PARAM, PLACE_PARAM, Routes } from "@/routes/routes";
import { PanelHeader } from "../components/panel-header";

/** Every conversation the user has, newest first; search by place name (§3.5). */
export default function ConversationsPage() {
    usePageMetadata({ title: "Conversations" });
    useSheetSnap("page");
    const navigate = useNavigate();
    const online = useOnline();
    const [q, setQ] = useState("");
    const debounced = useDebouncedValue(q.trim(), 300);
    const conversations = useConversations(debounced);
    const deleteOne = useDeleteConversation();
    const deleteAll = useDeleteAllConversations();
    const [deleting, setDeleting] = useState<ConversationListItem | null>(null);
    const [deleteAllOpen, setDeleteAllOpen] = useState(false);

    const items = conversations.data?.pages.flatMap((p) => p.data) ?? [];
    const fromPacks = conversations.data?.pages.some((p) => !!p.offline);

    const open = (c: ConversationListItem) => {
        const params = new URLSearchParams({ [PLACE_PARAM]: c.place.id, [CONVERSATION_PARAM]: c.id });
        navigate({ pathname: Routes.explore, search: params.toString() });
    };

    return (
        <>
            <PanelHeader
                title="Conversations"
                subtitle="Your questions about places. Only you can see them."
                actions={
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" aria-label="More actions" disabled={!online || (!items.length && !debounced)}>
                                <MoreHorizontal />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem className="text-error focus:text-error" onSelect={() => setDeleteAllOpen(true)}>
                                <Trash2 className="size-4" /> Delete all conversations
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                }
            />
            <div className="flex-none px-4 pb-3 md:px-6">
                <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted-text" />
                    <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by place name" aria-label="Search conversations by place name" className="rounded-full bg-surface-card pl-10 pr-10" />
                    {q && (
                        <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="absolute right-2 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted-text hover:bg-ink/[.06]">
                            <X className="size-4" />
                        </button>
                    )}
                </div>
                {fromPacks && (
                    <p className="mt-2 flex items-center gap-1.5 text-[13px] text-muted-text">
                        <WifiOff className="size-3.5" /> You're offline — showing conversations saved in offline packs.
                    </p>
                )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6">
                {conversations.isPending ? (
                    <ListSkeleton />
                ) : conversations.isError && !items.length ? (
                    <EmptyState
                        icon={MessagesSquare}
                        title="Couldn't load conversations"
                        description={conversations.error.message}
                        action={
                            <Button variant="secondary" onClick={() => void conversations.refetch()}>
                                Try again
                            </Button>
                        }
                    />
                ) : !items.length ? (
                    debounced ? (
                        <EmptyState icon={Search} title="No matches" description={`No conversations about a place matching “${debounced}”.`} />
                    ) : (
                        <EmptyState icon={MessagesSquare} title="No conversations yet" description="Open a place and tap “Ask about this place” — your questions and answers are kept here." />
                    )
                ) : (
                    <>
                        {items.map((c) => (
                            <PlaceRow
                                key={c.id}
                                name={c.place.name}
                                category={c.place.category}
                                onOpen={() => open(c)}
                                meta={[
                                    <span className="line-clamp-2 font-normal text-body">{c.last_question ?? c.title}</span>,
                                    `${getPlaceCategoryLabel(c.place.category)} · ${formatAgo(c.last_question_at ?? c.last_message_at)} · ${c.message_count} message${c.message_count === 1 ? "" : "s"}`,
                                ]}
                                trailing={
                                    <Button variant="ghost" size="icon" aria-label={`Delete conversation about ${c.place.name}`} onClick={() => setDeleting(c)} disabled={!online}>
                                        <Trash2 className="text-muted-text" />
                                    </Button>
                                }
                            />
                        ))}
                        {conversations.hasNextPage && (
                            <div className="flex justify-center px-4 pt-4">
                                <Button variant="secondary" onClick={() => void conversations.fetchNextPage()} loading={conversations.isFetchingNextPage}>
                                    Load more
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </div>

            <ConfirmationDialog
                isOpen={!!deleting}
                onClose={() => setDeleting(null)}
                title="Delete this conversation?"
                description={deleting ? `Your questions and answers about ${deleting.place.name} are removed on all your devices.` : ""}
                confirmText="Delete"
                variant="destructive"
                isLoading={deleteOne.isPending}
                onConfirm={() => deleting && deleteOne.mutate(deleting.id, { onSuccess: () => setDeleting(null) })}
            />
            <ConfirmationDialog
                isOpen={deleteAllOpen}
                onClose={() => setDeleteAllOpen(false)}
                title="Delete all conversations?"
                description="Every question and answer about every place is removed, on all your devices. This can't be undone."
                confirmText="Delete all"
                variant="destructive"
                isLoading={deleteAll.isPending}
                onConfirm={() => deleteAll.mutate(undefined, { onSuccess: () => setDeleteAllOpen(false) })}
            />
        </>
    );
}

const ListSkeleton = () => (
    <div>
        {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex gap-3 border-b border-hairline-soft px-4 py-3 md:pl-6">
                <Skeleton className="size-16 flex-none rounded-[10px]" />
                <div className="flex-1 space-y-2 pt-1">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-3.5 w-full" />
                    <Skeleton className="h-3 w-1/2" />
                </div>
            </div>
        ))}
    </div>
);
