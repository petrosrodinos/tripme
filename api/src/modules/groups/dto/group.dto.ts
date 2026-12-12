import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateGroupDto {
    @ApiProperty({ example: 'Lisbon trip', maxLength: 60 })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(60)
    name: string;
}

export class UpdateGroupDto extends CreateGroupDto {}

export class UpdateMembershipDto {
    @ApiProperty({ description: 'Share my live location with this group' })
    @IsBoolean()
    sharing_enabled: boolean;
}

export class AcceptInviteDto {
    @ApiProperty({ required: false, default: false, description: 'Start sharing my live location with the group on joining' })
    @IsOptional()
    @IsBoolean()
    sharing_enabled?: boolean;
}
