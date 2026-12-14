import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class ResolvePlaceDto {
    @ApiProperty({ description: 'Google place id from an autocomplete suggestion' })
    @IsString()
    @Matches(/^[A-Za-z0-9_-]{10,300}$/)
    google_place_id: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(5)
    lang?: string;
}

export class LookupAddressDto extends ResolvePlaceDto {
    @ApiProperty({ required: false, description: "Also return the address in the country's own language" })
    @IsOptional()
    @IsBoolean()
    local?: boolean;
}
