import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class IdentifyPlaceDto {
    @ApiProperty() @Type(() => Number) @IsLatitude() lat: number;
    @ApiProperty() @Type(() => Number) @IsLongitude() lng: number;

    @ApiProperty({ required: false, description: 'Compass heading in degrees' })
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(360)
    heading?: number;

    @ApiProperty({ required: false, description: 'Location accuracy in metres' })
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(0)
    @Max(100000)
    accuracy?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    @MaxLength(5)
    lang?: string;
}
