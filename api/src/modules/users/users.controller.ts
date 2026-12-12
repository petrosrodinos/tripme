import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { JwtGuard } from '@/shared/guards/jwt.guard';
import { CurrentUser } from '@/shared/decorators/current-user.decorator';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { UsersService } from './users.service';
import { UpdateMeDto } from './dto/update-me.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { DeleteMeDto } from './dto/delete-me.dto';
import { ChangePasswordDto } from './dto/change-password.dto';

@ApiTags('Me')
@ApiBearerAuth()
@UseGuards(JwtGuard)
@Controller('me')
export class UsersController {
    constructor(private readonly users: UsersService) {}

    @Get()
    @ApiOperation({ summary: 'Current user with preferences' })
    getMe(@CurrentUser('id') userId: string) {
        return this.users.getMe(userId);
    }

    @Patch()
    @ApiOperation({ summary: 'Update profile: name, sign-in email (takes effect immediately; the old address is notified) and phone' })
    updateMe(@CurrentUser('id') userId: string, @Body() dto: UpdateMeDto, @Req() req: Request) {
        return this.users.updateMe(userId, dto, req.ip);
    }

    @Delete()
    @PerMinute(5)
    @ApiOperation({ summary: 'Hard-delete the account and all its data (password confirmation required)' })
    deleteMe(@CurrentUser('id') userId: string, @Body() dto: DeleteMeDto, @Req() req: Request) {
        return this.users.deleteMe(userId, dto.password, req.ip);
    }

    @Get('preferences')
    getPreferences(@CurrentUser('id') userId: string) {
        return this.users.getPreferences(userId);
    }

    @Patch('preferences')
    updatePreferences(@CurrentUser('id') userId: string, @Body() dto: UpdatePreferencesDto) {
        return this.users.updatePreferences(userId, dto);
    }

    @Post('password')
    @HttpCode(200)
    @PerMinute(5)
    @ApiOperation({ summary: 'Change password (signs out other devices)' })
    changePassword(@CurrentUser('id') userId: string, @Body() dto: ChangePasswordDto) {
        return this.users.changePassword(userId, dto);
    }
}
