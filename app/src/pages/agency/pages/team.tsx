import { useState, type FC } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Copy, Send, UserMinus, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import ConfirmationDialog from "@/components/ui/confirmation-dialog";
import { useAddStaff, useAgency, useRemoveStaff, useRevokeStaffInvite, useUpdateStaff } from "@/features/agencies/hooks/use-agencies";
import { OrgRoles, type AgencyInvite, type AgencyStaff, type OrgRole } from "@/features/agencies/interfaces/agencies.interfaces";
import { getOrgRoleLabel, OrgRoleFormOptions } from "@/config/constants/dropdowns/agencies/org-role-form.options";
import { Routes } from "@/routes/routes";
import { usePageMetadata } from "@/hooks/use-page-metadata";
import { useAuthStore } from "@/stores/auth";
import { formatAgo } from "@/lib/format";
import { copyInviteLink } from "@/pages/groups/utils/share";
import { PageTitle } from "../components/page-title";
import { StaffDialog } from "../components/staff-dialog";
import { useConsoleAgencyId } from "../layout/console-context";

type Confirm = { kind: "remove"; staff: AgencyStaff } | { kind: "revoke"; invite: AgencyInvite };

/** The agency's owners and guides, and invites to people without an account yet. Owners manage it. */
const TeamPage: FC = () => {
    const agencyId = useConsoleAgencyId();
    const me = useAuthStore((s) => s.user?.id);
    const agency = useAgency(agencyId);
    usePageMetadata({ title: "Team" });
    const updateStaff = useUpdateStaff();
    const removeStaff = useRemoveStaff();
    const revokeInvite = useRevokeStaffInvite();
    const resendInvite = useAddStaff();
    const [staffOpen, setStaffOpen] = useState(false);
    const [confirm, setConfirm] = useState<Confirm | null>(null);
    const a = agency.data!;
    const isOwner = a.role === OrgRoles.OWNER;

    return (
        <>
            <PageTitle
                title="Team"
                subtitle={`${a.staff_count} on the team · owners run the agency, guides lead groups`}
                actions={
                    isOwner && (
                        <Button onClick={() => setStaffOpen(true)}>
                            <UserPlus /> Add to team
                        </Button>
                    )
                }
            />
            <section aria-label="Team">
                <div className="overflow-x-auto rounded-lg border border-hairline">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Name</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Role</TableHead>
                                <TableHead className="text-right">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {a.staff.map((s) => {
                                const self = s.user_id === me;
                                return (
                                    <TableRow key={s.user_id}>
                                        <TableCell className="font-medium">
                                            <Link to={Routes.console.teamMember(s.user_id)} className="hover:underline">
                                                {s.name}
                                            </Link>
                                            {self && <span className="font-normal text-muted-text"> (you)</span>}
                                        </TableCell>
                                        <TableCell className="text-muted-text">{s.email}</TableCell>
                                        <TableCell>
                                            {isOwner ? (
                                                <Select value={s.role} onValueChange={(role) => updateStaff.mutate({ id: a.id, userId: s.user_id, role: role as OrgRole })}>
                                                    <SelectTrigger aria-label={`Role of ${s.name}`} className="h-9 w-[130px]">
                                                        <SelectValue />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {OrgRoleFormOptions.map((o) => (
                                                            <SelectItem key={o.id} value={o.id}>
                                                                {o.label}
                                                            </SelectItem>
                                                        ))}
                                                    </SelectContent>
                                                </Select>
                                            ) : (
                                                getOrgRoleLabel(s.role)
                                            )}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <Button variant="ghost" size="icon-sm" aria-label={`Open ${s.name}`} title="View profile" asChild>
                                                <Link to={Routes.console.teamMember(s.user_id)}>
                                                    <ChevronRight />
                                                </Link>
                                            </Button>
                                            {isOwner && !self && (
                                                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${s.name}`} onClick={() => setConfirm({ kind: "remove", staff: s })}>
                                                    <UserMinus />
                                                </Button>
                                            )}
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                            {a.invites.map((i) => (
                                <TableRow key={i.id}>
                                    <TableCell>
                                        <span className="font-medium text-muted-text">Invited</span>
                                        <span className="block text-[13px] text-muted-text">No account yet · sent {formatAgo(i.created_at)}</span>
                                    </TableCell>
                                    <TableCell className="text-muted-text">{i.email}</TableCell>
                                    <TableCell className="text-muted-text">{getOrgRoleLabel(i.role)}</TableCell>
                                    <TableCell className="whitespace-nowrap text-right">
                                        {isOwner && (
                                            <Button
                                                variant="ghost"
                                                size="icon-sm"
                                                aria-label={`Resend the invite to ${i.email}`}
                                                title="Resend the invite (the previous link stops working)"
                                                disabled={resendInvite.isPending}
                                                onClick={() => resendInvite.mutate({ id: a.id, email: i.email, role: i.role })}
                                            >
                                                <Send />
                                            </Button>
                                        )}
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={`Copy the invite link for ${i.email}`}
                                            title="Copy the invite link"
                                            onClick={() => void copyInviteLink(i.invite_url)}
                                        >
                                            <Copy />
                                        </Button>
                                        <Button
                                            variant="ghost"
                                            size="icon-sm"
                                            aria-label={`Cancel the invite to ${i.email}`}
                                            title="Cancel the invite"
                                            onClick={() => setConfirm({ kind: "revoke", invite: i })}
                                        >
                                            <X />
                                        </Button>
                                    </TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            </section>

            <StaffDialog open={staffOpen} onOpenChange={setStaffOpen} agencyId={a.id} />
            <ConfirmationDialog
                isOpen={confirm?.kind === "remove"}
                onClose={() => setConfirm(null)}
                title={confirm?.kind === "remove" ? `Remove ${confirm.staff.name}?` : "Remove?"}
                description="They lose access to the agency's trips and leave the groups they lead."
                confirmText="Remove"
                variant="destructive"
                isLoading={removeStaff.isPending}
                onConfirm={() => confirm?.kind === "remove" && removeStaff.mutate({ id: a.id, userId: confirm.staff.user_id }, { onSuccess: () => setConfirm(null) })}
            />
            <ConfirmationDialog
                isOpen={confirm?.kind === "revoke"}
                onClose={() => setConfirm(null)}
                title="Cancel this invite?"
                description={confirm?.kind === "revoke" ? `The invite link sent to ${confirm.invite.email} stops working. You can invite them again later.` : ""}
                confirmText="Cancel invite"
                cancelText="Keep"
                variant="destructive"
                isLoading={revokeInvite.isPending}
                onConfirm={() => confirm?.kind === "revoke" && revokeInvite.mutate({ id: a.id, inviteId: confirm.invite.id }, { onSuccess: () => setConfirm(null) })}
            />
        </>
    );
};

export default TeamPage;
