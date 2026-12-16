import { useEffect, useState, type FC } from "react";
import { HeartPulse, Phone, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/config/api/axios";
import { useEmergencyCards, useTripAlerts, useUpdateTripSettings } from "@/features/agency-workspace/hooks/use-workspace";
import { OrgRoles, type TripDetail } from "@/features/agencies/interfaces/agencies.interfaces";
import type { AlertStatus, TravellerProfile } from "@/features/agency-workspace/interfaces/workspace.interfaces";
import { AlertCard } from "../alert-card";

/** The trip's alerts, the drift-alert distance, and travellers' emergency cards while it runs (spec §12.10). */
export const SafetyTab: FC<{ trip: TripDetail }> = ({ trip }) => {
    const [status, setStatus] = useState<AlertStatus>("open");
    const alerts = useTripAlerts(trip.id, status);
    const [showCards, setShowCards] = useState(false);
    const cards = useEmergencyCards(trip.id, showCards);
    const isOwner = trip.role === OrgRoles.OWNER;

    return (
        <div className="flex flex-col gap-10">
            <section aria-label="Alerts">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="font-semibold">Alerts</h3>
                    <Segmented<AlertStatus>
                        size="sm"
                        label="Show alerts"
                        value={status}
                        onChange={setStatus}
                        options={[
                            { value: "open", label: "Open" },
                            { value: "resolved", label: "Handled" },
                            { value: "all", label: "All" },
                        ]}
                    />
                </div>
                {alerts.isPending ? (
                    <Skeleton className="h-24 rounded-lg" />
                ) : !alerts.data?.data.length ? (
                    <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">{status === "open" ? "All clear on this trip." : "Nothing here."}</p>
                ) : (
                    <div className="flex flex-col gap-3">
                        {alerts.data.data.map((a) => (
                            <AlertCard key={a.id} alert={a} showTrip={false} />
                        ))}
                    </div>
                )}
            </section>

            <DriftSetting trip={trip} canEdit={isOwner} />

            <section aria-label="Emergency cards">
                <h3 className="mb-1 font-semibold">Emergency cards</h3>
                <p className="mb-3 max-w-2xl text-[15px] text-muted-text">Insurance, allergies, medication and an emergency contact, filled in by each traveller. Visible to the agency's team only while the trip runs.</p>
                {!showCards ? (
                    <Button variant="secondary" onClick={() => setShowCards(true)}>
                        <HeartPulse /> Show emergency cards
                    </Button>
                ) : cards.isPending ? (
                    <Skeleton className="h-32 rounded-lg" />
                ) : cards.isError ? (
                    <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">
                        {cards.error instanceof ApiError && cards.error.code === "AGENCY_TRIP_NOT_RUNNING" ? "Emergency cards open the day before the trip starts and close two days after it ends." : cards.error.message}
                    </p>
                ) : !cards.data.length ? (
                    <p className="rounded-lg border border-dashed border-hairline p-4 text-[15px] text-muted-text">No travellers have joined yet.</p>
                ) : (
                    <ul className="grid gap-3 md:grid-cols-2">
                        {cards.data.map((t) => (
                            <li key={t.user_id} className="rounded-lg border border-hairline p-4">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <div className="font-semibold">{t.name}</div>
                                        <div className="text-[13px] text-muted-text">{t.group_name}</div>
                                    </div>
                                    {t.phone && (
                                        <Button size="sm" variant="secondary" asChild>
                                            <a href={`tel:${t.phone}`}>
                                                <Phone /> Call
                                            </a>
                                        </Button>
                                    )}
                                </div>
                                {t.card ? <CardFields card={t.card} /> : <p className="mt-2 text-[14px] text-warning">Hasn't filled in an emergency card.</p>}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
};

const CardFields: FC<{ card: TravellerProfile }> = ({ card: c }) => {
    const rows: [string, string | null][] = [
        ["Blood type", c.blood_type],
        ["Allergies", c.allergies],
        ["Medication", c.medications],
        ["Dietary needs", c.dietary],
        ["Medical notes", c.medical_notes],
        ["Insurance", [c.insurance_provider, c.insurance_policy].filter(Boolean).join(" · ") || null],
        ["Insurance phone", c.insurance_phone],
        ["Emergency contact", [c.emergency_contact_name, c.emergency_contact_relation, c.emergency_contact_phone].filter(Boolean).join(" · ") || null],
    ];
    return (
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-[14px]">
            {rows
                .filter(([, v]) => v)
                .map(([k, v]) => (
                    <div key={k} className="contents">
                        <dt className="text-muted-text">{k}</dt>
                        <dd className="whitespace-pre-wrap">{v}</dd>
                    </div>
                ))}
        </dl>
    );
};

const DriftSetting: FC<{ trip: TripDetail; canEdit: boolean }> = ({ trip, canEdit }) => {
    const update = useUpdateTripSettings();
    const current = trip.settings.drift_alert_m;
    const [value, setValue] = useState(current ? String(current) : "");
    const [error, setError] = useState<string | null>(null);
    useEffect(() => setValue(current ? String(current) : ""), [current]);
    const n = Number(value);
    const valid = value === "" || (/^\d+$/.test(value) && n >= 100 && n <= 20000);
    const dirty = value !== (current ? String(current) : "");

    return (
        <section aria-label="Drift alert">
            <h3 className="mb-1 flex items-center gap-2 font-semibold">
                <ShieldAlert className="size-4" /> Away-from-the-group alert
            </h3>
            <p className="mb-3 max-w-2xl text-[15px] text-muted-text">
                Guides and owners are alerted when a traveller sharing their location is further than this from the group (the guide, or the others). It clears itself when they're back.
            </p>
            <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col gap-1.5">
                    <Label htmlFor="drift">Distance in metres</Label>
                    <Input id="drift" inputMode="numeric" className="w-44" placeholder="Off" value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))} disabled={!canEdit} />
                </div>
                {canEdit && (
                    <Button
                        variant="secondary"
                        disabled={!dirty || !valid}
                        loading={update.isPending}
                        onClick={() => {
                            setError(null);
                            update.mutate({ tripId: trip.id, input: { drift_alert_m: value ? n : null } }, { onError: (e) => setError(e.message) });
                        }}
                    >
                        {value ? "Save" : "Turn off"}
                    </Button>
                )}
            </div>
            {!valid && <p className="mt-1 text-[13px] text-error">Between 100 and 20 000 metres, or empty to turn it off.</p>}
            {error && <p className="mt-1 text-[13px] text-error">{error}</p>}
            {!canEdit && <p className="mt-1 text-[13px] text-muted-text">Owners change this.</p>}
        </section>
    );
};
