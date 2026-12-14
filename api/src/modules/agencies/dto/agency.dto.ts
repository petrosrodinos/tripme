import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { OrgRole } from 'generated/prisma';
import { Limits } from '@/shared/config/limits/limits.config';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateAgencyDto {
    @ApiProperty({ example: 'Aegean Tours', maxLength: Limits.agency.nameMax })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(Limits.agency.nameMax)
    name: string;
}

export class UpdateAgencyDto extends PartialType(CreateAgencyDto) {}

export class AddStaffDto {
    @ApiProperty({ example: 'guide@example.com', description: 'Email of an existing TripMe account' })
    @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
    @IsEmail({}, { message: 'Enter a valid email' })
    @MaxLength(200)
    email: string;

    @ApiProperty({ enum: OrgRole, required: false, default: OrgRole.GUIDE })
    @IsOptional()
    @IsEnum(OrgRole)
    role?: OrgRole;
}

const trimOrNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);

export class UpdateStaffDto {
    @ApiProperty({ enum: OrgRole, required: false, description: 'Owners only' })
    @IsOptional()
    @IsEnum(OrgRole)
    role?: OrgRole;

    @ApiProperty({ required: false, example: 'Senior guide' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(80)
    job_title?: string | null;

    @ApiProperty({ required: false, example: 'Greek, English, German' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(120)
    languages?: string | null;

    @ApiProperty({ required: false, description: 'Owners only' })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(2000)
    notes?: string | null;
}
