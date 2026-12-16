import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { openSse } from '@/shared/utils/sse/sse.utils';
import { GroupsService, seesAsStaff } from './services/groups.service';
import { InvitesService } from './services/invites.service';
import { GroupRealtimeService } from './services/group-realtime.service';
import { MeetingPointsService } from './services/meeting-points.service';
import { ArrivalsService } from './services/arrivals.service';
import { SetMeetingPointDto } from './dto/meeting-point.dto';
import { CreateGroupDto, UpdateGroupDto, UpdateMembershipDto } from './dto/group.dto';
import { BulkInviteDto, CreateInviteDto, MarkArrivalDto } from './dto/invite.dto';
import { GroupStreamEvents } from './interfaces/groups.interface';

@ApiTags('Groups')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('groups')
export class GroupsController {
    constructor(
        private readonly groups: GroupsService,
        private readonly invites: InvitesService,
        private readonly realtime: GroupRealtimeService,
        private readonly meetingPoints: MeetingPointsService,
        private readonly arrivals: ArrivalsService,
    ) {}

    @Get()
    @ApiOperation({ summary: "The user's travel groups" })
    list(@CurrentUser('id') userId: string) {
        return this.groups.list(userId);
    }

    @Post()
    @PerMinute(10)
    @ApiOperation({ summary: 'Create a group (the creator is its owner)' })
    create(@CurrentUser('id') userId: string, @Body() dto: CreateGroupDto) {
        return this.groups.create(userId, dto);
    }

    @Get(':id')
    @ApiOperation({ summary: 'Group with members (locations of those sharing) and pending invites; agency staff also get contacts, headcount and the join link' })
    get(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.groups.get(userId, id);
    }

    @Patch(':id')
    @ApiOperation({ summary: 'Rename (owner; agency owners for a trip group)' })
    rename(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateGroupDto) {
        return this.groups.rename(userId, id, dto);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete the group (owner; agency owners for a trip group)' })
    remove(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.groups.remove(userId, id);
    }

    @Post(':id/leave')
    @HttpCode(200)
    @ApiOperation({ summary: 'Leave; an owner hands over to the longest-standing member' })
    leave(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.groups.leave(userId, id);
    }

    @Delete(':id/members/:userId')
    @ApiOperation({ summary: 'Remove a member (owner)' })
    removeMember(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) memberId: string) {
        return this.groups.removeMember(userId, id, memberId);
    }

    @Patch(':id/me')
    @ApiOperation({ summary: 'Turn sharing my location with this group on or off' })
    updateMembership(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateMembershipDto) {
        return this.groups.setSharing(userId, id, dto.sharing_enabled);
    }

    @Post(':id/invites')
    @ApiOperation({ summary: 'Invite by phone (or, trip groups, email); returns whether it reached a TripMe user and a join link to share' })
    invite(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateInviteDto) {
        return this.invites.create(userId, id, dto);
    }

    @Post(':id/invites/bulk')
    @PerMinute(10)
    @ApiOperation({ summary: 'Agency staff: invite many travellers at once (CSV import); one result per row' })
    inviteMany(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BulkInviteDto) {
        return this.invites.createMany(userId, id, dto.invites);
    }

    @Post(':id/join-link')
    @HttpCode(200)
    @ApiOperation({ summary: "Agency staff: turn on (or replace) a trip group's join link that anyone can use" })
    enableJoinLink(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.invites.enableJoinLink(userId, id);
    }

    @Delete(':id/join-link')
    @ApiOperation({ summary: "Agency staff: turn off a trip group's join link" })
    disableJoinLink(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.invites.disableJoinLink(userId, id);
    }

    @Put(':id/arrivals/:userId')
    @ApiOperation({ summary: 'Agency staff: tick (or untick) a traveller as at the meeting point' })
    markArrival(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) travellerId: string, @Body() dto: MarkArrivalDto) {
        return this.arrivals.mark(userId, id, travellerId, dto.here);
    }

    @Get(':id/invites/:inviteId/link')
    @ApiOperation({ summary: 'Join link of a pending invite (to share it again)' })
    inviteLink(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('inviteId', ParseUUIDPipe) inviteId: string) {
        return this.invites.link(userId, id, inviteId);
    }

    @Delete(':id/invites/:inviteId')
    @ApiOperation({ summary: 'Cancel a pending invite (owner or sender)' })
    revokeInvite(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Param('inviteId', ParseUUIDPipe) inviteId: string) {
        return this.invites.revoke(userId, id, inviteId);
    }

    @Put(':id/meeting-point')
    @PerMinute(10)
    @ApiOperation({ summary: 'Set the meeting point, or rename / move it (only whoever set it, while in the group); members are notified' })
    setMeetingPoint(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SetMeetingPointDto) {
        return this.meetingPoints.set(userId, id, dto);
    }

    @Delete(':id/meeting-point')
    @ApiOperation({ summary: 'Clear the meeting point (only whoever set it, while in the group)' })
    clearMeetingPoint(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.meetingPoints.clear(userId, id);
    }

    @Get(':id/stream')
    @ApiOperation({ summary: 'Live member locations and changes (SSE): snapshot, location, member_updated, member_left, group_updated, invites_updated, meeting_point, headcount, removed' })
    async stream(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Req() req: Request, @Res() res: Response) {
        const access = await this.groups.access(id, userId);
        const sse = openSse(req, res);
        this.realtime.subscribe(id, userId, sse, seesAsStaff(access));
        sse.send(GroupStreamEvents.SNAPSHOT, await this.groups.snapshot(userId, id));
    }
}
