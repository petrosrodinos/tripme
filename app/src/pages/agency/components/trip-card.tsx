import type { FC } from "react";
import { Link } from "react-router-dom";
import type { TripSummary } from "@/features/agencies/interfaces/agencies.interfaces";
import { Routes } from "@/routes/routes";
import { TripStatusPill } from "./trip-status-pill";
import { formatTripDates } from "../utils/trip-dates";

export const TripCard: FC<{ agencyId: string; trip: TripSummary }> = ({ agencyId, trip: t }) => (
    <Link
        to={Routes.agency.agency_trip(agencyId, t.id)}
        className="flex h-full flex-col gap-1.5 rounded-lg border border-hairline p-4 outline-none transition-colors hover:bg-surface-soft focus-visible:ring-2 focus-visible:ring-primary"
    >
        <span className="flex items-start justify-between gap-2">
            <span className="title-sm min-w-0 truncate">{t.name}</span>
            <TripStatusPill status={t.status} />
        </span>
        <span className="text-[14px] text-muted-text">{formatTripDates(t.starts_on, t.ends_on)}</span>
        <span className="text-[14px] text-muted-text">
            {t.group_count} group{t.group_count === 1 ? "" : "s"} · {t.traveller_count} traveller{t.traveller_count === 1 ? "" : "s"}
        </span>
    </Link>
);
