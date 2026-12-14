import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import { Limits } from '@/shared/config/limits/limits.config';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class CreateTripDto {
    @ApiProperty({ example: 'Crete, 12–18 May', maxLength: Limits.agency.tripNameMax })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(Limits.agency.tripNameMax)
    name: string;

    @ApiProperty({ required: false, maxLength: Limits.agency.tripDescriptionMax, description: 'What the trip is about; empty clears it' })
    @IsOptional()
    @Transform(trim)
    @IsString()
    @MaxLength(Limits.agency.tripDescriptionMax)
    description?: string;

    @ApiProperty({ example: '2026-05-12', description: 'First day (YYYY-MM-DD)' })
    @Matches(DATE, { message: 'Use the format YYYY-MM-DD' })
    starts_on: string;

    @ApiProperty({ example: '2026-05-18', description: 'Last day (YYYY-MM-DD)' })
    @Matches(DATE, { message: 'Use the format YYYY-MM-DD' })
    ends_on: string;
}

export class UpdateTripDto extends PartialType(CreateTripDto) {}

export class CreateTripGroupDto {
    @ApiProperty({ example: 'Bus 1', maxLength: Limits.groups.nameMax })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(Limits.groups.nameMax)
    name: string;

    @ApiProperty({ type: [String], required: false, description: "Guides (the agency's staff) who lead this group" })
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(10)
    @IsUUID('all', { each: true })
    guide_ids?: string[];
}

export class UpdateTripGroupDto extends PartialType(CreateTripGroupDto) {}
