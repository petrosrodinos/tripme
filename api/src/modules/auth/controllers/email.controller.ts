import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PerMinute } from '@/shared/decorators/rate-limit.decorator';
import { Limits } from '@/shared/config/limits/limits.config';
import { EmailAuthService } from '../services/email.service';
import { RegisterEmailDto } from '../dto/register-email.dto';
import { LoginEmailDto } from '../dto/login-email.dto';
import { RefreshTokenDto } from '../dto/refresh-token.dto';
import { AuthResponse } from '../entities/auth-response.entity';
import { requestMeta } from '../utils/request-meta.utils';

@ApiTags('Authentication')
@Controller('auth')
export class EmailAuthController {
    constructor(private readonly authService: EmailAuthService) {}

    @Post('email/register')
    @PerMinute(Limits.rateLimits.authPerMinute)
    @ApiOperation({ summary: 'Register with email + password; returns a session' })
    @ApiBody({ type: RegisterEmailDto })
    @ApiResponse({ status: 201, type: AuthResponse })
    @ApiResponse({ status: 409, description: 'Email already registered' })
    register(@Body() dto: RegisterEmailDto, @Req() req: Request) {
        return this.authService.register(dto, requestMeta(req));
    }

    @Post('email/login')
    @HttpCode(200)
    @PerMinute(Limits.rateLimits.authPerMinute)
    @ApiOperation({ summary: 'Log in with email + password; returns a session for this device' })
    @ApiResponse({ status: 200, type: AuthResponse })
    login(@Body() dto: LoginEmailDto, @Req() req: Request) {
        return this.authService.login(dto, requestMeta(req));
    }

    @Post('refresh')
    @HttpCode(200)
    @PerMinute(30)
    @ApiOperation({ summary: 'Exchange a refresh token for a new session (rotates the refresh token)' })
    @ApiResponse({ status: 200, type: AuthResponse })
    refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
        return this.authService.refresh(dto.refresh_token, requestMeta(req));
    }

    @Post('logout')
    @HttpCode(200)
    @ApiOperation({ summary: 'Revoke this device session only' })
    logout(@Body() dto: RefreshTokenDto, @Req() req: Request) {
        return this.authService.logout(dto.refresh_token, requestMeta(req));
    }
}
