import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { openSse } from '@/shared/utils/sse/sse.utils';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { InvitesService } from './services/invites.service';
import { GroupRealtimeService } from './services/group-realtime.service';
import { AcceptInviteDto } from './dto/group.dto';

@ApiTags('Groups')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('invites')
export class InvitesController {
    constructor(
        private readonly invites: InvitesService,
        private readonly realtime: GroupRealtimeService,
    ) {}

    @Get()
    @ApiOperation({ summary: 'Pending group invites sent to my phone' })
    mine(@CurrentUser('id') userId: string) {
        return this.invites.mine(userId);
    }

    @Get('stream')
    @ApiOperation({ summary: 'Live updates of my invites (SSE): invites_updated' })
    stream(@CurrentUser('id') userId: string, @Req() req: Request, @Res() res: Response) {
        this.realtime.subscribeUser(userId, openSse(req, res));
    }

    @Get('link/:token')
    @PerMinute(30)
    @ApiOperation({ summary: 'Preview of a join link (group name, who invited, members)' })
    preview(@CurrentUser('id') userId: string, @Param('token') token: string) {
        return this.invites.preview(userId, token);
    }

    @Post('link/:token/accept')
    @HttpCode(200)
    @PerMinute(10)
    @ApiOperation({ summary: 'Join through a link, choosing whether to share my location' })
    acceptLink(@CurrentUser('id') userId: string, @Param('token') token: string, @Body() dto: AcceptInviteDto) {
        return this.invites.acceptByToken(userId, token, dto);
    }

    @Post(':id/accept')
    @HttpCode(200)
    @ApiOperation({ summary: 'Accept an invite, choosing whether to share my location' })
    accept(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AcceptInviteDto) {
        return this.invites.accept(userId, id, dto);
    }

    @Post(':id/decline')
    @HttpCode(200)
    decline(@CurrentUser('id') userId: string, @Param('id', ParseUUIDPipe) id: string) {
        return this.invites.decline(userId, id);
    }
}
