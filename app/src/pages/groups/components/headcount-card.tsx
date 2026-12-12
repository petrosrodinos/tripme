import type { FC } from "react";
import { Check, MessageSquare, Phone, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useMarkArrival } from "@/features/groups/hooks/use-groups";
import { GroupRoles, type GroupMember, type Headcount, type MeetingPoint } from "@/features/groups/interfaces/groups.interfaces";
import { usePreferences } from "@/features/users/hooks/use-users";
import { formatDistance } from "@/lib/format";
import { distanceMeters } from "@/lib/geo";
import { formatMeetTime } from "@/pages/agency/utils/meet-time";

interface HeadcountCardProps {
    groupId: string;
    point: MeetingPoint;
    headcount: Headcount;
    members: GroupMember[];
    online: boolean;
}

/**
 * Guides' headcount at the meeting point: "18/22 here", then who's missing, how far they are,
 * and a call / text / tick for each. Travellers who share their location tick themselves on arrival.
 */
export const HeadcountCard: FC<HeadcountCardProps> = ({ groupId, point, headcount, members, online }) => {
    const prefs = usePreferences();
    const mark = useMarkArrival();
    const missing = members
        .filter((m) => m.role === GroupRoles.MEMBER && !m.arrival)
        .map((m) => ({ member: m, away: m.location ? distanceMeters(m.location, point) : null }))
        // Nearest first; no location last.
        .sort((a, b) => (a.away ?? Infinity) - (b.away ?? Infinity));
    const done = headcount.total > 0 && headcount.here === headcount.total;

    return (
        <section aria-label="Headcount" className="mt-3 rounded-lg border border-hairline p-3.5">
            <div className="flex items-baseline justify-between gap-2">
                <div className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-muted-text">
                    <Users className="size-3.5" /> Headcount{headcount.meet_at ? ` · ${formatMeetTime(headcount.meet_at)}` : ""}
                </div>
                <span className={done ? "font-semibold text-success" : "font-semibold"}>
                    <span className="tabular-nums">
                        {headcount.here}/{headcount.total}
                    </span>{" "}
                    here
                </span>
            </div>
            <Progress value={headcount.total ? (headcount.here / headcount.total) * 100 : 0} className="mt-2 h-2" aria-label="Travellers at the meeting point" />
            {done ? (
                <p className="mt-2 flex items-center gap-1.5 text-[14px] text-success">
                    <Check className="size-4" /> Everyone's here.
                </p>
            ) : (
                missing.length > 0 && (
                    <ul className="mt-2">
                        {missing.map(({ member: m, away }) => (
                            <li key={m.user_id} className="flex min-h-12 items-center gap-2 border-b border-hairline-soft py-1.5 last:border-b-0">
                                <div className="min-w-0 flex-1">
                                    <div className="truncate font-medium">{m.name}</div>
                                    <div className="truncate text-[13px] text-muted-text">
                                        {away != null ? `${formatDistance(away, prefs.units)} away` : m.sharing_enabled ? "Waiting for location" : "Not sharing location"}
                                    </div>
                                </div>
                                {m.phone && (
                                    <>
                                        <Button asChild variant="ghost" size="icon-sm" aria-label={`Call ${m.name}`}>
                                            <a href={`tel:${m.phone}`}>
                                                <Phone />
                                            </a>
                                        </Button>
                                        <Button asChild variant="ghost" size="icon-sm" aria-label={`Text ${m.name}`}>
                                            <a href={`sms:${m.phone}`}>
                                                <MessageSquare />
                                            </a>
                                        </Button>
                                    </>
                                )}
                                <Button variant="soft" size="sm" disabled={!online || mark.isPending} onClick={() => mark.mutate({ id: groupId, userId: m.user_id, here: true })}>
                                    <Check /> Here
                                </Button>
                            </li>
                        ))}
                    </ul>
                )
            )}
        </section>
    );
};
