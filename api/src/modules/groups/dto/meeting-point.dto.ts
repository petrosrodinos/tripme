import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsLatitude, IsLongitude, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : (value ?? undefined));

export class SetMeetingPointDto {
    @ApiProperty({ example: 'Main entrance of the castle', maxLength: 80 })
    @Transform(trim)
    @IsString()
    @MinLength(1)
    @MaxLength(80)
    name: string;

    @ApiProperty({ example: 38.7139 })
    @IsLatitude()
    lat: number;

    @ApiProperty({ example: -9.1334 })
    @IsLongitude()
    lng: number;

    @ApiProperty({ required: false, example: 'Castelo de São Jorge, Lisbon', maxLength: 200 })
    @IsOptional()
    @Transform(trimOrNull)
    @IsString()
    @MaxLength(200)
    address?: string;

    @ApiProperty({ required: false, description: 'Internal place id, when picked from search' })
    @IsOptional()
    @IsUUID()
    place_id?: string;

    @ApiProperty({ required: false, description: 'Google place id, when picked from search (better directions)' })
    @IsOptional()
    @IsString()
    @MaxLength(300)
    google_place_id?: string;

    @ApiProperty({ required: false, nullable: true, example: '2026-05-14T17:00:00.000Z', description: 'When the group should be there (omit or null for no time)' })
    @IsOptional()
    @IsDateString()
    meet_at?: string | null;
}
