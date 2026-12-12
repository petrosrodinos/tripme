import { Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { AgenciesService } from './services/agencies.service';

/** Staff invite links: a public preview (before signing in or up) and accepting with an account. */
@ApiTags('Agencies')
@Controller('agency-invites')
export class AgencyInvitesController {
    constructor(private readonly agencies: AgenciesService) {}

    @Get(':token')
    @PerMinute(30)
    @ApiOperation({ summary: 'Preview of a staff invite (agency, email, role); 404 when expired or cancelled' })
    preview(@Param('token') token: string) {
        return this.agencies.previewInvite(token);
    }

    @Post(':token/accept')
    @HttpCode(200)
    @UseGuards(JwtGuard)
    @ApiBearerAuth()
    @PerMinute(10)
    @ApiOperation({ summary: 'Join the agency with the signed-in account (must be the invited email)' })
    accept(@CurrentUser('id') userId: string, @Param('token') token: string) {
        return this.agencies.acceptInvite(userId, token);
    }
}
