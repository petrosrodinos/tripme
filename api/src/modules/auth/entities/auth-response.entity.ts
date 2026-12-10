import { ApiProperty } from '@nestjs/swagger';

export class AuthUserEntity {
    @ApiProperty() id: string;
    @ApiProperty() email: string;
    @ApiProperty({ nullable: true }) display_name: string | null;
    @ApiProperty({ enum: ['USER', 'ADMIN'] }) role: string;
    @ApiProperty() created_at: Date;
}

export class AuthResponse {
    @ApiProperty({ description: 'Short-lived JWT access token' })
    access_token: string;

    @ApiProperty({ description: 'Access token expiry (unix seconds)' })
    expires_in: number;

    @ApiProperty({ description: 'Opaque refresh token for this device (rotated on every refresh)' })
    refresh_token: string;

    @ApiProperty({ type: AuthUserEntity })
    user: AuthUserEntity;
}
