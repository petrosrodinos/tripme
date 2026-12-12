import type { OrgRole } from "@/features/agencies/interfaces/agencies.interfaces";

export const OrgRoleFormOptions: { id: OrgRole; label: string; description: string }[] = [
    { id: "GUIDE", label: "Guide", description: "Runs the groups they lead: travellers, meeting points, headcounts." },
    { id: "OWNER", label: "Owner", description: "Also manages the agency, its team and its trips." },
];

export const getOrgRoleLabel = (id: string) => OrgRoleFormOptions.find((o) => o.id === id)?.label ?? id;
export const getOrgRoleDescription = (id: string) => OrgRoleFormOptions.find((o) => o.id === id)?.description ?? "";
