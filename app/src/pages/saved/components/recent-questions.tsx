import type { FC } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronRight, MessageCircle } from "lucide-react";
import { Overline } from "@/components/ui/overline";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryStyle } from "@/config/categories";
import { useConversations } from "@/features/conversations/hooks/use-conversations";
import type { ConversationListItem, Paged } from "@/features/conversations/interfaces/conversations.interfaces";
import type { OfflinePackConversation } from "@/lib/offline-store";
import { openPlaceSheet } from "@/lib/open-place";
import { formatAgo } from "@/lib/format";
import { Routes } from "@/routes/routes";

const MAX_ROWS = 3;

interface RecentRow {
    id: string;
    placeId: string;
    title: string;
    subtitle: string | null;
    category: string | null;
    at: string | null;
}

/** "Recent questions" (§3.5): the newest place conversations, and a way into the Conversations screen. */
export const RecentQuestions: FC = () => {
    const [, setSearchParams] = useSearchParams();
    const conversations = useConversations("");
    // Offline, the hook answers from offline packs in `offline` (no place names there).
    const first = conversations.data?.pages[0] as (Paged<ConversationListItem> & { offline?: OfflinePackConversation[] }) | undefined;

    const rows: RecentRow[] = first?.data.length
        ? first.data.slice(0, MAX_ROWS).map((c) => ({
              id: c.id,
              placeId: c.place.id,
              title: c.place.name,
              subtitle: c.last_question ?? c.title,
              category: c.place.category,
              at: c.last_question_at ?? c.last_message_at,
          }))
        : (first?.offline ?? [])
              .slice()
              .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at))
              .slice(0, MAX_ROWS)
              .map((c) => ({ id: c.id, placeId: c.place_id, title: c.title, subtitle: null, category: null, at: c.last_message_at }));

    if (!conversations.isLoading && !rows.length) return null;

    return (
        <section aria-labelledby="recent-questions" className="mt-6 pb-4">
            <div className="flex items-center justify-between px-4 md:px-6">
                <Overline id="recent-questions">
                    <MessageCircle /> Recent questions
                </Overline>
                <Link to={Routes.profile.conversations} className="-mr-2 inline-flex min-h-11 items-center gap-0.5 rounded-md px-2 text-sm font-medium text-primary hover:underline">
                    See all <ChevronRight className="size-4" />
                </Link>
            </div>
            {conversations.isLoading
                ? Array.from({ length: 2 }, (_, i) => (
                      <div key={i} className="flex items-center gap-3 px-4 py-3 md:px-6">
                          <Skeleton className="size-10 rounded-full" />
                          <div className="flex-1">
                              <Skeleton className="h-4 w-1/2" />
                              <Skeleton className="mt-2 h-3 w-3/4" />
                          </div>
                      </div>
                  ))
                : rows.map((r) => {
                      const style = categoryStyle(r.category);
                      const Icon = r.category ? style.icon : MessageCircle;
                      return (
                          <button
                              key={r.id}
                              type="button"
                              onClick={() => openPlaceSheet(setSearchParams, r.placeId, r.id)}
                              className="flex min-h-16 w-full items-center gap-3 border-b border-hairline-soft px-4 py-2.5 text-left hover:bg-surface-soft md:px-6"
                          >
                              <span className="grid size-10 flex-none place-items-center rounded-full bg-surface-card" style={{ color: r.category ? style.color : undefined }}>
                                  <Icon className="size-[18px]" />
                              </span>
                              <span className="min-w-0 flex-1">
                                  <span className="block truncate font-semibold text-ink">{r.title}</span>
                                  {r.subtitle && <span className="block truncate text-sm text-muted-text">{r.subtitle}</span>}
                              </span>
                              {r.at && <span className="caption flex-none text-muted-text">{formatAgo(r.at)}</span>}
                          </button>
                      );
                  })}
        </section>
    );
};
