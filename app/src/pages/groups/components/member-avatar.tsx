import type { FC } from "react";
import { memberColor, memberInitials } from "@/features/groups/utils/members.utils";
import { cn } from "@/lib/utils";

/** Round avatar with initials in the member's map colour (same as their map marker). */
export const MemberAvatar: FC<{ userId: string; name: string; dimmed?: boolean; className?: string }> = ({ userId, name, dimmed, className }) => (
    <div
        aria-hidden
        className={cn("grid size-10 flex-none place-items-center rounded-full text-[13px] font-bold text-white", dimmed && "opacity-50 grayscale", className)}
        style={{ background: memberColor(userId) }}
    >
        {memberInitials(name)}
    </div>
);
