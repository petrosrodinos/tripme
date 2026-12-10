import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsISO8601, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';

export class UpdateUserPlaceDto {
    @ApiProperty({ required: false, nullable: true, maxLength: 500, description: 'Personal note (null clears it)' })
    @IsOptional()
    @ValidateIf((_, v) => v !== null)
    @IsString()
    @MaxLength(500)
    note?: string | null;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsBoolean()
    visited?: boolean;

    @ApiProperty({ required: false, description: 'Visited date (ISO 8601); defaults to now when marking visited' })
    @IsOptional()
    @IsISO8601()
    visited_at?: string;
}

export class UploadJournalPhotoDto {
    @ApiProperty({ required: false, maxLength: 200 })
    @IsOptional()
    @IsString()
    @MaxLength(200)
    caption?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsISO8601()
    taken_at?: string;
}
