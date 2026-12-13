import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsLatitude, IsLongitude, IsOptional, IsString, IsUrl, Matches, MaxLength, ValidateNested } from 'class-validator';

export class PushKeysDto {
    @ApiProperty()
    @IsString()
    @MaxLength(200)
    p256dh: string;

    @ApiProperty()
    @IsString()
    @MaxLength(100)
    auth: string;
}

export class SavePushSubscriptionDto {
    @ApiProperty({ description: 'Push service endpoint from PushSubscription.toJSON()' })
    @IsUrl({ protocols: ['https'], require_tld: true })
    @MaxLength(1000)
    endpoint: string;

    @ApiProperty({ type: PushKeysDto })
    @ValidateNested()
    @Type(() => PushKeysDto)
    keys: PushKeysDto;

    @ApiProperty({ required: false, description: 'Current position; stored only as a ≈ 10 km area for rain alerts' })
    @IsOptional()
    @IsLatitude()
    lat?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsLongitude()
    lng?: number;
}

export class DeletePushSubscriptionDto {
    @ApiProperty()
    @IsUrl({ protocols: ['https'], require_tld: true })
    @MaxLength(1000)
    endpoint: string;
}

export const NativePlatforms = ['android', 'ios'] as const;
export type NativePlatform = (typeof NativePlatforms)[number];

/** A native app's FCM registration token (spec §12.3). */
export class SaveDeviceDto {
    @ApiProperty({ description: 'FCM registration token from the native app' })
    @IsString()
    @Matches(/^[\w:-]{20,4096}$/)
    token: string;

    @ApiProperty({ enum: NativePlatforms })
    @IsIn(NativePlatforms)
    platform: NativePlatform;

    @ApiProperty({ required: false, description: 'Current position; stored only as a ≈ 10 km area for rain alerts' })
    @IsOptional()
    @IsLatitude()
    lat?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsLongitude()
    lng?: number;
}

export class DeleteDeviceDto {
    @ApiProperty()
    @IsString()
    @Matches(/^[\w:-]{20,4096}$/)
    token: string;
}
