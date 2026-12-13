import { useState, type FC } from "react";
import { Megaphone, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAnnouncements, useSendAnnouncement } from "@/features/agency-workspace/hooks/use-workspace";
import type { TripDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import { formatAgo } from "@/lib/format";

const ALL = "__all";
const MAX = 500;

/** One-to-many announcements (spec §12.10): a push to the trip or a group, SMS for those without the app. */
export const AnnouncementsTab: FC<{ trip: TripDetail }> = ({ trip }) => {
    const list = useAnnouncements(trip.id);
    const send = useSendAnnouncement(trip.id);
    const [body, setBody] = useState("");
    const [group, setGroup] = useState(ALL);
    const [sms, setSms] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const text = body.trim();

    const submit = () => {
        setError(null);
        send.mutate(
            { body: text, group_id: group === ALL ? null : group, sms_fallback: sms },
            {
                onSuccess: () => {
                    setBody("");
                    setSms(false);
                },
                onError: (e) => setError(e.message),
            },
        );
    };

    return (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <section aria-label="New announcement" className="flex flex-col gap-3 rounded-lg border border-hairline p-4">
                <Label htmlFor="announcement">New announcement</Label>
                <Textarea id="announcement" rows={4} maxLength={MAX} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Bus leaves at 9:00 sharp from the hotel entrance. Bring swimwear!" />
                <div className="text-right text-[12px] text-muted-text">
                    {body.length}/{MAX}
                </div>
                {trip.groups.length > 1 && (
                    <div className="flex flex-col gap-1.5">
                        <Label>To</Label>
                        <Select value={group} onValueChange={setGroup}>
                            <SelectTrigger aria-label="Send to">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value={ALL}>Everyone on the trip</SelectItem>
                                {trip.groups.map((g) => (
                                    <SelectItem key={g.id} value={g.id}>
                                        {g.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}
                <label className="flex items-center justify-between gap-3 rounded-lg bg-surface-soft p-3">
                    <span>
                        <span className="block text-[15px] font-medium">Text those without notifications</span>
                        <span className="block text-[13px] text-muted-text">SMS to travellers the push didn't reach and who gave a phone number.</span>
                    </span>
                    <Switch checked={sms} onCheckedChange={setSms} aria-label="SMS fallback" />
                </label>
                {error && <p className="text-[13px] text-error">{error}</p>}
                <Button className="self-end" onClick={submit} disabled={!text} loading={send.isPending}>
                    <Send /> Send
                </Button>
            </section>
            <section aria-label="Sent">
                <h3 className="mb-2 font-semibold">Sent</h3>
                {list.isPending ? (
                    <Skeleton className="h-40 rounded-lg" />
                ) : !list.data?.length ? (
                    <p className="flex items-center gap-2 rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">
                        <Megaphone className="size-4" /> No announcements yet.
                    </p>
                ) : (
                    <ul className="flex flex-col gap-2">
                        {list.data.map((a) => (
                            <li key={a.id} className="rounded-lg border border-hairline p-3">
                                <p className="whitespace-pre-wrap text-[15px]">{a.body}</p>
                                <p className="mt-1 text-[13px] text-muted-text">
                                    {a.group_name ?? "Everyone"} · {a.author ?? "Agency"} · {formatAgo(a.created_at)} · {a.push_sent}/{a.recipients} notified
                                    {a.sms_fallback ? ` · ${a.sms_sent} by SMS` : ""}
                                </p>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
};
