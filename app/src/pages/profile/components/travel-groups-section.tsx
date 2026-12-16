import type { FC } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, Mail, MapPinned, Plus, Users } from "lucide-react";
import { useGroups, useMyInvites } from "@/features/groups/hooks/use-groups";
import { useHasAgency } from "@/features/agencies/hooks/use-agencies";
import { Routes } from "@/routes/routes";
import { SettingButton, SettingGroup } from "./setting-row";

/** How many groups Profile lists before "All groups". */
const SHOWN = 3;

/** Profile's entry to travel groups: pending invites, your groups (sharing state) and the full list. */
export const TravelGroupsSection: FC = () => {
    const navigate = useNavigate();
    const groups = useGroups().data ?? [];
    const invites = useMyInvites().data ?? [];
    const hasAgency = useHasAgency();
    const toList = () => navigate(Routes.groups.root);

    return (
        <SettingGroup title="Travel groups">
            {invites.length > 0 && (
                <SettingButton
                    icon={Mail}
                    label={
                        <span className="flex items-center gap-2">
                            Group invites <span className="size-2 rounded-full bg-primary" aria-hidden />
                        </span>
                    }
                    value={`${invites.length} waiting`}
                    onClick={toList}
                />
            )}
            {groups.slice(0, SHOWN).map((g) => (
                <SettingButton
                    key={g.id}
                    icon={g.sharing_enabled ? MapPinned : Users}
                    label={<span className="block truncate">{g.name}</span>}
                    value={`${g.member_count} ${g.member_count === 1 ? "member" : "members"}${g.sharing_enabled ? " · Sharing" : ""}`}
                    onClick={() => navigate(Routes.groups.detail(g.id))}
                />
            ))}
            {groups.length > 0 ? (
                <SettingButton icon={Users} label={groups.length > SHOWN ? `All groups (${groups.length})` : "All groups"} onClick={toList} />
            ) : (
                <SettingButton
                    icon={Plus}
                    label={
                        <span className="block">
                            Start a travel group
                            <span className="block text-[13px] text-muted-text">See each other on the map while you travel</span>
                        </span>
                    }
                    onClick={toList}
                />
            )}
            {hasAgency && <SettingButton icon={Building2} label="Agency console" hint="For travel agencies: run group trips, guides and headcounts" onClick={() => navigate(Routes.console.root)} />}
        </SettingGroup>
    );
};
