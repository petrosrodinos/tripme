import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude, IsOptional, IsString, IsUrl, MaxLength, ValidateNested } from 'class-validator';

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
