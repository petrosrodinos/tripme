import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { InvitesService } from './services/invites.service';

/** Public: a join link opened before signing in or up shows what it is for. */
@ApiTags('Groups')
@Controller('join-links')
export class JoinLinksController {
    constructor(private readonly invites: InvitesService) {}

    @Get(':token')
    @PerMinute(30)
    @ApiOperation({ summary: 'Public preview of a join link (group, trip, who invited)' })
    preview(@Param('token') token: string) {
        return this.invites.preview(null, token);
    }
}
