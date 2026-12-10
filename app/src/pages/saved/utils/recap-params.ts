import { Routes } from "@/routes/routes";

/** Query params of the recap screen: a date range, or a list. */
export const RecapParams = { FROM: "from", TO: "to", LIST: "list" } as const;

export const recapPath = (params: { from?: string | null; to?: string | null; list?: string | null }) => {
    const search = new URLSearchParams();
    if (params.list) search.set(RecapParams.LIST, params.list);
    else {
        if (params.from) search.set(RecapParams.FROM, params.from);
        if (params.to) search.set(RecapParams.TO, params.to);
    }
    const qs = search.toString();
    return qs ? `${Routes.saved.recap}?${qs}` : Routes.saved.recap;
};
